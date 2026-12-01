"""
Almacenamiento: dónde se guardan los resultados de comparación ya calculados y el catálogo.

Hay dos almacenes con los mismos métodos:
    AlmacenMemoria  ... no necesita configuración; lo guardado se pierde al reiniciar.
    AlmacenSupabase ... guarda en tu base de datos de Supabase (ver supabase/schema.sql).

Supabase se maneja por su API REST (PostgREST) con la biblioteca estándar de Python (urllib),
así no hace falta instalar nada más. Si SUPABASE_URL y SUPABASE_SERVICE_KEY no están definidas,
se usa la memoria y todo funciona igual.

Los errores de Supabase se convierten en AlmacenError con un mensaje que dice qué arreglar.
"""
from __future__ import annotations

import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request

from .datos import Pelicula


class AlmacenError(Exception):
    """Algo falló al guardar o leer. El mensaje explica qué hacer."""


# ======================================================================
# Almacén en memoria
# ======================================================================
class AlmacenMemoria:
    nombre = "memoria"

    def __init__(self, aviso: str | None = None):
        self.aviso = aviso  # por qué no se está usando Supabase, si hubo un problema de configuración
        self._comparaciones: dict[str, dict] = {}
        self._catalogo: dict[int, dict] = {}

    def guardar_comparacion(self, clave: str, parametros: dict, resultado: dict) -> None:
        self._comparaciones[clave] = resultado

    def leer_comparacion(self, clave: str) -> dict | None:
        return self._comparaciones.get(clave)

    def sincronizar_catalogo(self, peliculas: dict[int, Pelicula]) -> int:
        self._catalogo = {i: _fila_catalogo(p) for i, p in peliculas.items()}
        return len(self._catalogo)

    def diagnostico(self) -> dict:
        detalle = "Sin Supabase: los resultados guardados se pierden al reiniciar la API."
        if self.aviso:
            detalle += f" Motivo: {self.aviso}"
        return {"ok": True, "almacen": self.nombre, "detalle": detalle}


# ======================================================================
# Almacén en Supabase
# ======================================================================
class AlmacenSupabase:
    nombre = "supabase"
    LOTE_CATALOGO = 500  # filas por petición al subir el catálogo

    def __init__(self, url: str, clave: str, tiempo_limite: float = 10.0):
        self.url = _normalizar_url(url)
        self.clave = clave.strip()
        self.tiempo_limite = tiempo_limite
        if not self.clave:
            raise AlmacenError("SUPABASE_SERVICE_KEY está vacía")

    # ---------- comunicación con Supabase ----------
    def _cabeceras(self, extra: dict | None = None) -> dict:
        cabeceras = {"apikey": self.clave, "Content-Type": "application/json"}
        # Las claves antiguas son JWT y van también como Bearer. Las nuevas (sb_secret_...) no son JWT:
        # solo van en `apikey`.
        if self.clave.startswith("eyJ"):
            cabeceras["Authorization"] = f"Bearer {self.clave}"
        cabeceras.update(extra or {})
        return cabeceras

    def _pedir(self, metodo: str, tabla: str, parametros: dict | None = None, cuerpo=None, extra: dict | None = None):
        """Una petición a la API REST de Supabase. Devuelve el JSON de la respuesta (o None si viene vacía)."""
        url = f"{self.url}/rest/v1/{tabla}"
        if parametros:
            url += "?" + urllib.parse.urlencode(parametros)
        datos = json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None
        peticion = urllib.request.Request(url, data=datos, method=metodo, headers=self._cabeceras(extra))
        try:
            with urllib.request.urlopen(peticion, timeout=self.tiempo_limite) as respuesta:
                texto = respuesta.read().decode("utf-8")
                return json.loads(texto) if texto else None
        except urllib.error.HTTPError as error:
            raise AlmacenError(_explicar_error(error.code, error.read().decode("utf-8", errors="replace"))) from None
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            raise AlmacenError(f"No se pudo conectar a Supabase ({error}). SUPABASE_URL debe ser solo https://xxxx.supabase.co") from None

    # ---------- operaciones ----------
    def guardar_comparacion(self, clave: str, parametros: dict, resultado: dict) -> None:
        """Inserta la comparación; si ya existía esa clave, la reemplaza (upsert)."""
        self._pedir(
            "POST", "comparaciones", {"on_conflict": "clave"},
            cuerpo={"clave": clave, "parametros": parametros, "resultado": resultado},
            extra={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )

    def leer_comparacion(self, clave: str) -> dict | None:
        filas = self._pedir("GET", "comparaciones", {"clave": f"eq.{clave}", "select": "resultado", "limit": "1"})
        return filas[0]["resultado"] if filas else None

    def sincronizar_catalogo(self, peliculas: dict[int, Pelicula]) -> int:
        """Sube (o actualiza) el catálogo: solo id, título, año y cantidad de usuarios. Sin calificaciones."""
        filas = [_fila_catalogo(p) for p in peliculas.values()]
        for inicio in range(0, len(filas), self.LOTE_CATALOGO):
            self._pedir(
                "POST", "peliculas", {"on_conflict": "id"},
                cuerpo=filas[inicio : inicio + self.LOTE_CATALOGO],
                extra={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
        return len(filas)

    def diagnostico(self) -> dict:
        """Hace una consulta real a cada tabla y dice qué falla, si algo falla."""
        rol = _rol_de_la_clave(self.clave)
        try:
            for tabla in ("peliculas", "comparaciones"):
                self._pedir("GET", tabla, {"select": "id", "limit": "1"})
        except AlmacenError as error:
            return {"ok": False, "almacen": self.nombre, "rol_de_la_clave": rol, "detalle": str(error)}
        detalle = "Conexión y tablas correctas."
        if rol in ("anon", "publishable"):
            detalle += f" Aviso: la clave es '{rol}'; para escribir hace falta la service_role o secret."
        return {"ok": True, "almacen": self.nombre, "rol_de_la_clave": rol, "detalle": detalle}


# ======================================================================
# Ayudas
# ======================================================================
def _fila_catalogo(p: Pelicula) -> dict:
    """Lo único que se guarda de cada película. A propósito NO incluye usuarios ni calificaciones."""
    return {"id": p.id, "titulo": p.titulo, "anio": p.anio, "n_usuarios": len(p.usuarios)}


def _normalizar_url(url: str) -> str:
    """Acepta 'https://xxxx.supabase.co', con o sin barra final, y también si pegaron '/rest/v1'."""
    url = url.strip().rstrip("/")
    if url.endswith("/rest/v1"):
        url = url[: -len("/rest/v1")]
    es_local = url.startswith(("http://localhost", "http://127.0.0.1"))  # http solo se permite en pruebas locales
    if not url.startswith("https://") and not es_local:
        raise AlmacenError("SUPABASE_URL debe empezar por https:// (por ejemplo https://xxxx.supabase.co)")
    return url


def _rol_de_la_clave(clave: str) -> str:
    """Qué tipo de clave es: service_role / secret (sirven para escribir) o anon / publishable (no)."""
    if clave.startswith("sb_secret_"):
        return "secret"
    if clave.startswith("sb_publishable_"):
        return "publishable"
    if clave.startswith("eyJ"):  # JWT: el rol va en la parte central, codificada en base64
        try:
            parte = clave.split(".")[1]
            parte += "=" * (-len(parte) % 4)
            return json.loads(base64.urlsafe_b64decode(parte)).get("role", "desconocido")
        except (IndexError, ValueError):
            return "desconocido"
    return "desconocido"


def _explicar_error(codigo_http: int, texto: str) -> str:
    """Traduce un error de Supabase a una instrucción concreta."""
    try:
        info = json.loads(texto)
    except ValueError:
        info = {}
    codigo, mensaje = str(info.get("code", "")), str(info.get("message", texto[:200]))
    if codigo in ("PGRST205", "42P01") or "schema cache" in mensaje:
        return "La tabla no existe: ejecuta supabase/schema.sql en el SQL Editor de Supabase"
    if codigo == "42501" or "row-level security" in mensaje:
        return "Sin permiso de escritura: SUPABASE_SERVICE_KEY debe ser la clave service_role (o secret), no la anon/publishable"
    if codigo_http in (401, 403):
        return "Supabase rechazó la clave: revisa SUPABASE_SERVICE_KEY"
    return f"Supabase respondió {codigo_http}: {mensaje}"


def crear_almacen():
    """Supabase si están SUPABASE_URL y SUPABASE_SERVICE_KEY; si no (o si están mal), memoria."""
    url, clave = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")
    if url and clave:
        try:
            return AlmacenSupabase(url, clave)
        except AlmacenError as error:  # configuración inválida: la API sigue funcionando sin guardar
            return AlmacenMemoria(aviso=str(error))
    return AlmacenMemoria()
