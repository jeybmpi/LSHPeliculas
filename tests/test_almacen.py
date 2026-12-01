"""
Pruebas del almacenamiento (memoria y Supabase).

Para probar el cliente de Supabase sin internet, se levanta un servidor local que imita lo básico de la
API REST de Supabase (PostgREST): revisa la clave, guarda filas, hace upsert y devuelve los mismos
errores. OJO: esto prueba que nuestro cliente arma bien las peticiones; la prueba con tu proyecto real de
Supabase la haces tú con `scripts/precalcular.py` y la ruta /api/health/db.
"""
import base64
import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from lsh.almacen import AlmacenError, AlmacenMemoria, AlmacenSupabase, _normalizar_url, _rol_de_la_clave, crear_almacen
from lsh.datos import Pelicula, generar_peliculas_sinteticas
from lsh.servicio import Servicio

CLAVE_BUENA = "sb_secret_clave_de_prueba"


# ---------- Servidor falso de Supabase ----------
class _Estado:
    def __init__(self):
        self.clave_valida = CLAVE_BUENA
        self.tablas = {"comparaciones": {}, "peliculas": {}}  # tabla -> {llave: fila}
        self.peticiones = []  # todo lo que llegó, para revisar cabeceras y parámetros


class _Manejador(BaseHTTPRequestHandler):
    def log_message(self, *args):  # silencia el registro en pantalla
        pass

    def _responder(self, codigo, cuerpo=None):
        datos = json.dumps(cuerpo).encode() if cuerpo is not None else b""
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def _revisar(self):
        """Valida la clave y la tabla. Devuelve (tabla, consulta), o None si ya respondió con un error."""
        estado = self.server.estado
        partes = urlparse(self.path)
        consulta = parse_qs(partes.query)
        estado.peticiones.append({"metodo": self.command, "ruta": partes.path, "consulta": consulta, "cabeceras": {k.lower(): v for k, v in self.headers.items()}})
        if self.headers.get("apikey") != estado.clave_valida:
            self._responder(401, {"message": "Invalid API key"})
            return None
        tabla = partes.path.rsplit("/", 1)[-1]
        if tabla not in estado.tablas:
            self._responder(404, {"code": "PGRST205", "message": f"Could not find the table 'public.{tabla}' in the schema cache"})
            return None
        return tabla, consulta

    def do_GET(self):
        revisado = self._revisar()
        if revisado:
            tabla, consulta = revisado
            filas = list(self.server.estado.tablas[tabla].values())
            if "clave" in consulta:
                valor = consulta["clave"][0].removeprefix("eq.")
                filas = [f for f in filas if f["clave"] == valor]
            self._responder(200, filas[: int(consulta.get("limit", ["100"])[0])])

    def do_POST(self):
        cuerpo = json.loads(self.rfile.read(int(self.headers["Content-Length"])))  # leer siempre el cuerpo
        revisado = self._revisar()
        if revisado:
            tabla, _consulta = revisado
            columna = "clave" if tabla == "comparaciones" else "id"
            for fila in cuerpo if isinstance(cuerpo, list) else [cuerpo]:
                self.server.estado.tablas[tabla][fila[columna]] = fila  # upsert
            self._responder(201)


class ConServidorFalso(unittest.TestCase):
    def setUp(self):
        self.estado = _Estado()
        self.servidor = ThreadingHTTPServer(("127.0.0.1", 0), _Manejador)
        self.servidor.estado = self.estado
        threading.Thread(target=self.servidor.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.servidor.server_address[1]}"
        self.almacen = AlmacenSupabase(self.url, CLAVE_BUENA, tiempo_limite=2)

    def tearDown(self):
        self.servidor.shutdown()
        self.servidor.server_close()


class PruebasClienteSupabase(ConServidorFalso):
    def test_guardar_y_leer(self):
        self.almacen.guardar_comparacion("abc", {"umbral": 0.4}, {"resultados": [1, 2, 3]})
        self.assertEqual(self.almacen.leer_comparacion("abc"), {"resultados": [1, 2, 3]})

    def test_leer_inexistente_devuelve_none(self):
        self.assertIsNone(self.almacen.leer_comparacion("no-existe"))

    def test_guardar_dos_veces_reemplaza(self):
        self.almacen.guardar_comparacion("abc", {}, {"v": 1})
        self.almacen.guardar_comparacion("abc", {}, {"v": 2})
        self.assertEqual(len(self.estado.tablas["comparaciones"]), 1)
        self.assertEqual(self.almacen.leer_comparacion("abc"), {"v": 2})

    def test_la_peticion_lleva_lo_que_supabase_exige(self):
        self.almacen.guardar_comparacion("abc", {}, {})
        peticion = self.estado.peticiones[-1]
        self.assertEqual(peticion["metodo"], "POST")
        self.assertEqual(peticion["consulta"]["on_conflict"], ["clave"])  # para que sea upsert
        self.assertIn("merge-duplicates", peticion["cabeceras"]["prefer"])
        self.assertEqual(peticion["cabeceras"]["apikey"], CLAVE_BUENA)
        self.assertNotIn("authorization", peticion["cabeceras"])  # las claves sb_secret_ no son JWT: solo apikey

    def test_clave_jwt_tambien_va_como_bearer(self):
        def parte(d):
            return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
        jwt = f"{parte({'alg': 'HS256'})}.{parte({'role': 'service_role'})}.firma"
        self.estado.clave_valida = jwt
        almacen = AlmacenSupabase(self.url, jwt, tiempo_limite=2)
        almacen.leer_comparacion("x")
        self.assertEqual(self.estado.peticiones[-1]["cabeceras"]["authorization"], f"Bearer {jwt}")
        self.assertEqual(almacen.diagnostico()["rol_de_la_clave"], "service_role")

    def test_catalogo_en_lotes_y_sin_calificaciones(self):
        pelis = {i: Pelicula(i, f"Peli {i}", 1990, frozenset({1, 2, 3})) for i in range(1, 1201)}
        self.assertEqual(self.almacen.sincronizar_catalogo(pelis), 1200)
        posts = [p for p in self.estado.peticiones if p["metodo"] == "POST"]
        self.assertEqual(len(posts), 3)  # 500 + 500 + 200
        fila = self.estado.tablas["peliculas"][1]
        self.assertEqual(set(fila), {"id", "titulo", "anio", "n_usuarios"})  # nada de usuarios ni calificaciones
        self.assertEqual(fila["n_usuarios"], 3)

    def test_error_clave_incorrecta(self):
        malo = AlmacenSupabase(self.url, "otra_clave", tiempo_limite=2)
        with self.assertRaisesRegex(AlmacenError, "rechazó la clave"):
            malo.leer_comparacion("x")

    def test_error_tabla_inexistente(self):
        del self.estado.tablas["comparaciones"]
        with self.assertRaisesRegex(AlmacenError, "schema.sql"):
            self.almacen.leer_comparacion("x")

    def test_error_sin_conexion(self):
        self.servidor.shutdown()
        self.servidor.server_close()
        with self.assertRaisesRegex(AlmacenError, "No se pudo conectar"):
            self.almacen.leer_comparacion("x")
        # tearDown vuelve a cerrar el servidor: es seguro hacerlo dos veces

    def test_diagnostico(self):
        d = self.almacen.diagnostico()
        self.assertTrue(d["ok"])
        self.assertEqual(d["rol_de_la_clave"], "secret")
        del self.estado.tablas["peliculas"]
        d = self.almacen.diagnostico()
        self.assertFalse(d["ok"])
        self.assertIn("schema.sql", d["detalle"])


class PruebasServicioConAlmacen(ConServidorFalso):
    """El servicio usando un almacén real (el servidor falso) y fallando de formas realistas."""

    def crear(self, almacen=None, origen="prueba"):
        pelis, _ = generar_peliculas_sinteticas(n_peliculas=100, n_grupos_parecidos=5)
        return Servicio(pelis, origen, almacen or self.almacen)

    def test_flujo_calculada_guardada_en_memoria_y_forzada(self):
        s1 = self.crear()
        r = s1.comparar([[20, 5]], umbral=0.5, tamanos=[50, 100])
        self.assertEqual(r["origen_resultado"], "calculada")
        self.assertEqual(len(self.estado.tablas["comparaciones"]), 1)  # quedó guardada en "Supabase"

        self.assertEqual(s1.comparar([[20, 5]], umbral=0.5, tamanos=[50, 100])["origen_resultado"], "en_memoria")

        # Un servicio NUEVO (como si la API se reiniciara) la encuentra guardada y no recalcula
        s2 = self.crear()
        r2 = s2.comparar([[20, 5]], umbral=0.5, tamanos=[50, 100])
        self.assertEqual(r2["origen_resultado"], "guardada")
        self.assertEqual(r2["resultados"], r["resultados"])

        self.assertEqual(s2.comparar([[20, 5]], umbral=0.5, tamanos=[50, 100], forzar=True)["origen_resultado"], "calculada")

    def test_datos_distintos_no_comparten_resultado(self):
        self.crear(origen="MovieLens 100K").comparar([[20, 5]], umbral=0.5, tamanos=[50])
        self.crear(origen="Datos sintéticos").comparar([[20, 5]], umbral=0.5, tamanos=[50])
        self.assertEqual(len(self.estado.tablas["comparaciones"]), 2)  # dos claves distintas

    def test_si_supabase_falla_la_comparacion_igual_se_calcula(self):
        self.estado.clave_valida = "otra"  # ahora Supabase rechazará nuestra clave
        r = self.crear().comparar([[20, 5]], umbral=0.5, tamanos=[50])
        self.assertEqual(r["origen_resultado"], "calculada")
        self.assertEqual(len(r["avisos"]), 2)  # no pudo leer ni guardar, y lo avisa
        self.assertIn("rechazó la clave", r["avisos"][0])

    def test_respuesta_con_memoria_no_trae_avisos(self):
        r = self.crear(AlmacenMemoria()).comparar([[20, 5]], umbral=0.5, tamanos=[50])
        self.assertNotIn("avisos", r)
        self.assertEqual(r["almacen"], "memoria")


class PruebasAyudas(unittest.TestCase):
    def test_normalizar_url(self):
        self.assertEqual(_normalizar_url("https://abc.supabase.co/"), "https://abc.supabase.co")
        self.assertEqual(_normalizar_url(" https://abc.supabase.co/rest/v1 "), "https://abc.supabase.co")
        with self.assertRaises(AlmacenError):
            _normalizar_url("http://abc.supabase.co")  # http inseguro: no se permite
        with self.assertRaises(AlmacenError):
            _normalizar_url("abc.supabase.co")

    def test_rol_de_la_clave(self):
        self.assertEqual(_rol_de_la_clave("sb_secret_x"), "secret")
        self.assertEqual(_rol_de_la_clave("sb_publishable_x"), "publishable")
        self.assertEqual(_rol_de_la_clave("cualquier_cosa"), "desconocido")
        self.assertEqual(_rol_de_la_clave("eyJmalo"), "desconocido")

    def test_crear_almacen_segun_el_entorno(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(crear_almacen().nombre, "memoria")
        with mock.patch.dict(os.environ, {"SUPABASE_URL": "https://abc.supabase.co", "SUPABASE_SERVICE_KEY": "sb_secret_x"}, clear=True):
            self.assertEqual(crear_almacen().nombre, "supabase")
        with mock.patch.dict(os.environ, {"SUPABASE_URL": "abc.supabase.co", "SUPABASE_SERVICE_KEY": "sb_secret_x"}, clear=True):
            almacen = crear_almacen()  # URL inválida: no debe tumbar la API, cae a memoria y explica por qué
            self.assertEqual(almacen.nombre, "memoria")
            self.assertIn("https://", almacen.diagnostico()["detalle"])

    def test_almacen_memoria(self):
        a = AlmacenMemoria()
        self.assertIsNone(a.leer_comparacion("x"))
        a.guardar_comparacion("x", {}, {"v": 1})
        self.assertEqual(a.leer_comparacion("x"), {"v": 1})
        self.assertEqual(a.sincronizar_catalogo({1: Pelicula(1, "A", None, frozenset({1}))}), 1)


if __name__ == "__main__":
    unittest.main()
