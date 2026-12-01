"""
Capa de servicio: todo lo que la API ofrece, escrito como funciones de Python puro.

Por qué existe esta capa: así la lógica y las validaciones se pueden probar sin levantar un servidor,
y api/index.py queda como un envoltorio delgado que solo conecta rutas HTTP con estos métodos.

Convención de errores (la API los traduce a códigos HTTP):
    ValueError  -> 400  (el dato que mandó el usuario no es válido)
    LookupError -> 404  (la película pedida no existe)
"""
from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path

from . import core
from .almacen import AlmacenError, AlmacenMemoria, crear_almacen
from .datos import Pelicula, cargar_movielens_100k, generar_peliculas_sinteticas
from .pipeline import BuscadorPeliculas, buscar_ids_por_titulo, comparar, paso_a_paso

# --- Límites para que nadie tumbe el servidor pidiendo cálculos gigantes ---
MAX_HASHES = 400  # b * r no puede pasar de aquí
MAX_CONFIGURACIONES = 4  # configuraciones (b, r) por comparación
MAX_TAMANOS = 5  # tamaños de banco por comparación

# Películas del ejemplo por defecto del paso a paso (una saga, para que haya parecidas de verdad)
EJEMPLO_TITULOS = ["Star Wars (1977)", "Return of the Jedi", "Empire Strikes Back", "Raiders of the Lost Ark", "Toy Story", "Fargo"]

# Si cambia el algoritmo de comparación, subir este número: así no se reutilizan resultados guardados viejos
VERSION_ALGORITMO = 1

RAIZ_PROYECTO = Path(__file__).resolve().parent.parent


# ======================================================================
# Validaciones pequeñas (cada una lanza ValueError con un mensaje claro)
# ======================================================================
def _validar_br(b, r) -> None:
    if not isinstance(b, int) or not isinstance(r, int) or b < 1 or r < 1:
        raise ValueError("b (bandas) y r (filas por banda) deben ser enteros positivos")
    if b * r > MAX_HASHES:
        raise ValueError(f"b * r no puede superar {MAX_HASHES} funciones hash (pediste {b * r})")


def _validar_umbral(umbral) -> float:
    if not isinstance(umbral, (int, float)) or not 0 < umbral <= 1:
        raise ValueError("El umbral de Jaccard debe estar entre 0 (sin incluir) y 1")
    return float(umbral)


def _a_lista(valor) -> list[str]:
    """Acepta 'a, b, c' o ['a', 'b', 'c'] y devuelve la lista de elementos sin espacios sobrantes."""
    if isinstance(valor, str):
        valor = valor.split(",")
    return [str(x).strip() for x in valor if str(x).strip()]


def _a_numeros(valor, nombre: str) -> list[float]:
    """Acepta '1, 0' o [1, 0] y devuelve la lista de números."""
    try:
        return [float(x) for x in _a_lista(valor)]
    except ValueError:
        raise ValueError(f"El vector {nombre} solo puede tener números separados por comas") from None


# ======================================================================
# El servicio
# ======================================================================
class Servicio:
    def __init__(self, peliculas: dict[int, Pelicula], origen: str, almacen=None):
        self.peliculas = peliculas
        self.almacen = almacen or AlmacenMemoria()  # dónde se guardan las comparaciones (memoria o Supabase)
        self.origen = origen  # texto que dice de dónde vienen los datos
        # Títulos normalizados (sin tildes ni mayúsculas) para buscar sin preocuparse por eso
        self._titulos_norm = {i: core.normalizar(p.titulo) for i, p in peliculas.items()}
        self._buscadores: dict[tuple, BuscadorPeliculas] = {}  # un índice LSH por cada (b, r) ya usado
        self._comparaciones: dict[str, dict] = {}  # comparaciones ya calculadas EN ESTE PROCESO (la más rápida)

    # ---------- información general ----------
    def info(self) -> dict:
        return {
            "origen_datos": self.origen,
            "n_peliculas": len(self.peliculas),
            "almacen": self.almacen.nombre,
            "max_hashes": MAX_HASHES,
            "creditos": "MovieLens 100K: Harper y Konstan (2015), https://doi.org/10.1145/2827872",
        }

    def _resumen(self, id_pelicula: int) -> dict:
        p = self.peliculas[id_pelicula]
        return {"id": p.id, "titulo": p.titulo, "anio": p.anio, "n_usuarios": len(p.usuarios)}

    def _existe(self, id_pelicula: int) -> None:
        if id_pelicula not in self.peliculas:
            raise LookupError(f"No existe la película con id {id_pelicula}")

    # ---------- catálogo ----------
    def catalogo(self, q: str = "", limite: int = 20) -> dict:
        """Busca películas por título (sin importar tildes ni mayúsculas). Las más populares primero."""
        limite = max(1, min(int(limite), 100))
        consulta = core.normalizar(q)
        ids = [i for i, titulo in self._titulos_norm.items() if consulta in titulo]
        ids.sort(key=lambda i: -len(self.peliculas[i].usuarios))
        return {"total": len(ids), "peliculas": [self._resumen(i) for i in ids[:limite]]}

    # ---------- buscar parecidas ----------
    def _buscador(self, b: int, r: int) -> BuscadorPeliculas:
        """Construye el índice LSH la primera vez que se pide un (b, r) y lo reutiliza después."""
        if (b, r) not in self._buscadores:
            self._buscadores[(b, r)] = BuscadorPeliculas(self.peliculas, b, r)
        return self._buscadores[(b, r)]

    def parecidas(self, id_pelicula: int, b: int = 40, r: int = 3, umbral: float = 0.3, maximo: int = 10) -> dict:
        self._existe(id_pelicula)
        _validar_br(b, r)
        umbral = _validar_umbral(umbral)
        maximo = max(1, min(int(maximo), 50))
        resultado = self._buscador(b, r).parecidas_a(id_pelicula, umbral, maximo)
        resultado["configuracion"] = {"b": b, "r": r, "umbral_lsh": round(core.umbral_aprox(b, r), 4), "umbral_jaccard": umbral}
        return resultado

    # ---------- paso a paso ----------
    def ejemplo_ids(self) -> list[int]:
        """Ids del ejemplo por defecto: la saga de Star Wars y otras; si no están, las primeras películas."""
        ids = buscar_ids_por_titulo(self.peliculas, EJEMPLO_TITULOS)
        return ids if len(ids) >= 5 else sorted(self.peliculas)[:6]

    def paso_a_paso(self, ids: list[int] | None = None, b: int = 4, r: int = 3, semilla: int = 7, personalizado: dict | None = None) -> dict:
        """Paso a paso con películas del catálogo (ids) o con un caso inventado por el usuario (personalizado)."""
        _validar_br(b, r)
        if not isinstance(semilla, int):
            raise ValueError("La semilla debe ser un entero")

        if personalizado:  # caso nuevo: conjuntos o textos que escribió el usuario
            peliculas, ids = self._construir_personalizado(personalizado)
            resultado = paso_a_paso(peliculas, ids, b, r, semilla)
            resultado["origen"] = "personalizado"
            return resultado

        ids = ids or self.ejemplo_ids()
        if len(set(ids)) != len(ids):
            raise ValueError("Hay películas repetidas en la lista")
        for i in ids:
            self._existe(i)
        resultado = paso_a_paso(self.peliculas, ids, b, r, semilla)
        resultado["origen"] = "catálogo"
        return resultado

    @staticmethod
    def _construir_personalizado(datos: dict) -> tuple[dict[int, Pelicula], list[int]]:
        """Convierte lo que escribió el usuario en películas temporales (ids 1, 2, 3...).

        modo "conjuntos": cada contenido es una lista separada por comas  ("a, b, c")
        modo "textos":    cada contenido es un texto, y se vuelve conjunto de k-shingles de palabras
        """
        modo = datos.get("modo", "conjuntos")
        if modo not in ("conjuntos", "textos"):
            raise ValueError("El modo debe ser 'conjuntos' o 'textos'")
        k = datos.get("k", 3)
        if modo == "textos" and not (isinstance(k, int) and 1 <= k <= 10):
            raise ValueError("k debe ser un entero entre 1 y 10")
        items = datos.get("items", [])
        if not 2 <= len(items) <= 8:
            raise ValueError("Escribe entre 2 y 8 elementos")

        peliculas: dict[int, Pelicula] = {}
        for numero, item in enumerate(items, start=1):
            nombre = (item.get("nombre") or "").strip() or f"Elemento {numero}"
            contenido = item.get("contenido", "")
            elementos = _a_lista(contenido) if modo == "conjuntos" else core.shingles_palabras(contenido, k)
            if not elementos:
                raise ValueError(f"«{nombre}» no tiene elementos")
            peliculas[numero] = Pelicula(numero, nombre, None, frozenset(elementos))
        return peliculas, list(peliculas)

    # ---------- comparación contra fuerza bruta ----------
    def comparar(self, configuraciones: list | None = None, umbral: float = 0.4, tamanos: list[int] | None = None, forzar: bool = False) -> dict:
        """LSH contra fuerza bruta. Busca el resultado primero en memoria, luego en el almacén, y si no existe lo calcula.

        forzar=True salta la búsqueda y recalcula (y vuelve a guardar).
        La respuesta trae `origen_resultado`: "calculada", "guardada" (venía del almacén) o "en_memoria".
        """
        n = len(self.peliculas)
        configuraciones = configuraciones or [[20, 5], [25, 4], [40, 3]]
        if not 1 <= len(configuraciones) <= MAX_CONFIGURACIONES:
            raise ValueError(f"Elige entre 1 y {MAX_CONFIGURACIONES} configuraciones (b, r)")
        pares = []
        for c in configuraciones:
            if len(c) != 2:
                raise ValueError("Cada configuración debe ser un par [b, r]")
            _validar_br(c[0], c[1])
            pares.append((c[0], c[1]))
        umbral = _validar_umbral(umbral)

        # Por defecto: un cuarto, la mitad y todo el banco, para ver cómo crece el beneficio de LSH
        tamanos = sorted(tamanos or {max(2, n // 4), max(2, n // 2), n})
        if not 1 <= len(tamanos) <= MAX_TAMANOS or any(not isinstance(t, int) or not 2 <= t <= n for t in tamanos):
            raise ValueError(f"Los tamaños deben ser enteros entre 2 y {n} (máximo {MAX_TAMANOS})")

        parametros = {"version": VERSION_ALGORITMO, "datos": self.origen, "n_peliculas": n, "configuraciones": pares, "umbral": umbral, "tamanos": tamanos}
        clave = hashlib.sha1(json.dumps(parametros, sort_keys=True).encode("utf-8")).hexdigest()
        avisos = []

        # 1) ¿Ya está en memoria?
        if clave in self._comparaciones and not forzar:
            return self._respuesta_comparacion(self._comparaciones[clave], "en_memoria", avisos)

        # 2) ¿Está en el almacén (por ejemplo, calculada antes y guardada en Supabase)?
        if not forzar:
            guardada = None
            try:
                guardada = self.almacen.leer_comparacion(clave)
            except AlmacenError as error:  # Supabase falló: seguimos calculando, sin romper nada
                avisos.append(f"No se pudo leer lo guardado: {error}")
            if guardada is not None:
                self._comparaciones[clave] = guardada
                return self._respuesta_comparacion(guardada, "guardada", avisos)

        # 3) Calcularla (es lo lento) y guardarla para la próxima vez
        resultado = comparar(self.peliculas, pares, umbral, tamanos)
        self._comparaciones[clave] = resultado
        try:
            self.almacen.guardar_comparacion(clave, parametros, resultado)
        except AlmacenError as error:
            avisos.append(f"No se pudo guardar el resultado: {error}")
        return self._respuesta_comparacion(resultado, "calculada", avisos)

    def _respuesta_comparacion(self, resultado: dict, origen_resultado: str, avisos: list[str]) -> dict:
        """Copia del resultado con datos sobre de dónde salió (no se modifica el que está guardado)."""
        respuesta = {**resultado, "origen_resultado": origen_resultado, "almacen": self.almacen.nombre}
        if avisos:
            respuesta["avisos"] = avisos
        return respuesta

    def diagnostico_almacen(self) -> dict:
        return self.almacen.diagnostico()

    # ---------- teoría: curva en S ----------
    def curva_s(self, b: int, r: int, s: float | None = None, puntos: int = 101) -> dict:
        """Puntos de la curva P(candidata) = 1 - (1 - s^r)^b, su umbral y, si se pide, el valor en un s."""
        _validar_br(b, r)
        puntos = max(2, min(int(puntos), 500))
        curva = [{"s": i / (puntos - 1), "p": core.prob_candidato(i / (puntos - 1), b, r)} for i in range(puntos)]
        consulta = None
        if s is not None:
            if not 0 <= s <= 1:
                raise ValueError("s debe estar entre 0 y 1")
            consulta = {"s": s, "p": core.prob_candidato(s, b, r)}
        return {"b": b, "r": r, "umbral_aprox": core.umbral_aprox(b, r), "curva": curva, "consulta": consulta}

    # ---------- calculadoras (para resolver en vivo casos como B1 a B4) ----------
    @staticmethod
    def calc_jaccard(a, b) -> dict:
        A, B = set(_a_lista(a)), set(_a_lista(b))
        if not A and not B:
            raise ValueError("Escribe al menos un elemento en alguno de los dos conjuntos")
        comunes, union = A & B, A | B
        return {
            "a": sorted(A), "b": sorted(B), "interseccion": sorted(comunes), "union": sorted(union),
            "jaccard": core.jaccard(A, B), "fraccion": f"{len(comunes)}/{len(union)}",
        }

    @staticmethod
    def calc_shingles(texto1: str, texto2: str, k: int = 3) -> dict:
        if not isinstance(k, int) or not 1 <= k <= 10:
            raise ValueError("k debe ser un entero entre 1 y 10")
        s1, s2 = core.shingles_palabras(texto1, k), core.shingles_palabras(texto2, k)
        if not s1 and not s2:
            raise ValueError("Escribe al menos un texto")
        comunes = s1 & s2
        return {
            "k": k, "shingles1": sorted(s1), "shingles2": sorted(s2), "n1": len(s1), "n2": len(s2),
            "comunes": sorted(comunes), "n_union": len(s1 | s2), "jaccard": core.jaccard(s1, s2),
        }

    @staticmethod
    def calc_hiperplanos(v1, v2) -> dict:
        x, y = _a_numeros(v1, "1"), _a_numeros(v2, "2")
        if not x or len(x) != len(y):
            raise ValueError("Los dos vectores deben tener la misma cantidad de números (al menos uno)")
        if math.hypot(*x) == 0 or math.hypot(*y) == 0:
            raise ValueError("Un vector de ceros no tiene dirección")
        theta = core.angulo_grados(x, y)
        return {"v1": x, "v2": y, "angulo_grados": theta, "prob_mismo_lado": core.prob_mismo_lado(x, y), "coseno": math.cos(math.radians(theta))}


# ======================================================================
# Carga de datos al arrancar
# ======================================================================
def cargar_servicio(carpeta: str | None = None, almacen=None) -> Servicio:
    """Carga MovieLens desde LSH_DATA_DIR (por defecto data/ml-100k). Si no está, usa datos inventados."""
    carpeta = Path(carpeta or os.environ.get("LSH_DATA_DIR") or RAIZ_PROYECTO / "data" / "ml-100k")
    almacen = almacen or crear_almacen()  # Supabase si está configurado; si no, memoria
    if (carpeta / "u.data").exists() and (carpeta / "u.item").exists():
        return Servicio(cargar_movielens_100k(str(carpeta)), "MovieLens 100K", almacen)
    peliculas, _ = generar_peliculas_sinteticas(n_peliculas=400, n_usuarios=800, n_grupos_parecidos=15)
    return Servicio(peliculas, "Datos sintéticos (no se encontró MovieLens)", almacen)
