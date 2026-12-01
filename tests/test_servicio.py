"""Pruebas de la capa de servicio: validaciones, calculadoras de los casos B1 a B4 y funciones de la API."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from lsh.datos import generar_peliculas_sinteticas
from lsh.servicio import Servicio, cargar_servicio


def crear_servicio() -> Servicio:
    pelis, _ = generar_peliculas_sinteticas(n_peliculas=200, n_grupos_parecidos=8)
    return Servicio(pelis, "prueba")


class CalculadorasDeVerificacion(unittest.TestCase):
    """Los casos B1 a B4 resueltos a través del servicio, igual que se harían en vivo en la interfaz."""

    def setUp(self):
        self.s = crear_servicio()

    def test_B1(self):
        r = self.s.calc_jaccard("a, b, c, d", "c, d, e, f")
        self.assertAlmostEqual(r["jaccard"], 1 / 3)
        self.assertEqual(r["fraccion"], "2/6")

    def test_B1_acepta_listas(self):
        self.assertAlmostEqual(self.s.calc_jaccard(["a", "b"], ["b", "c"])["jaccard"], 1 / 3)

    def test_B2(self):
        r = self.s.calc_shingles("la nube permite alquilar recursos por demanda", "la nube permite rentar recursos por demanda", 3)
        self.assertEqual((r["n1"], r["n2"]), (5, 5))
        self.assertAlmostEqual(r["jaccard"], 0.25)
        self.assertEqual(r["comunes"], ["la nube permite", "recursos por demanda"])

    def test_B3(self):
        r = self.s.curva_s(20, 5, s=0.8)
        self.assertAlmostEqual(r["umbral_aprox"], 0.549, places=3)
        self.assertAlmostEqual(r["consulta"]["p"], 0.99964, places=5)
        self.assertEqual(len(r["curva"]), 101)

    def test_B4(self):
        r = self.s.calc_hiperplanos("1, 0", "1, 1")
        self.assertAlmostEqual(r["angulo_grados"], 45.0)
        self.assertAlmostEqual(r["prob_mismo_lado"], 0.75)

    def test_errores_claros(self):
        with self.assertRaises(ValueError):
            self.s.calc_jaccard("", "")
        with self.assertRaises(ValueError):
            self.s.calc_hiperplanos("1, 0", "1, 1, 1")  # distinto tamaño
        with self.assertRaises(ValueError):
            self.s.calc_hiperplanos("0, 0", "1, 1")  # vector nulo
        with self.assertRaises(ValueError):
            self.s.calc_hiperplanos("a, b", "1, 1")  # no son números
        with self.assertRaises(ValueError):
            self.s.calc_shingles("hola", "hola", k=0)


class FuncionesDeLaApi(unittest.TestCase):
    def setUp(self):
        self.s = crear_servicio()

    def test_catalogo_busca_sin_importar_mayusculas(self):
        r = self.s.catalogo("PARECIDA 1", limite=5)
        self.assertGreaterEqual(r["total"], 1)
        self.assertLessEqual(len(r["peliculas"]), 5)
        self.assertEqual(set(r["peliculas"][0]), {"id", "titulo", "anio", "n_usuarios"})

    def test_catalogo_vacio_devuelve_todo_limitado(self):
        r = self.s.catalogo("", limite=1000)  # el límite máximo es 100
        self.assertEqual(r["total"], 200)
        self.assertEqual(len(r["peliculas"]), 100)

    def test_parecidas_y_error_404(self):
        r = self.s.parecidas(1, b=20, r=5, umbral=0.5)
        self.assertEqual(r["configuracion"]["b"], 20)
        self.assertIn(2, [p["id"] for p in r["parecidas"]])  # las películas 1 y 2 son una pareja plantada
        with self.assertRaises(LookupError):
            self.s.parecidas(99999)

    def test_validaciones_de_b_y_r(self):
        with self.assertRaises(ValueError):
            self.s.parecidas(1, b=0, r=3)
        with self.assertRaises(ValueError):
            self.s.parecidas(1, b=200, r=3)  # 600 > MAX_HASHES
        with self.assertRaises(ValueError):
            self.s.parecidas(1, umbral=1.5)

    def test_paso_a_paso_por_defecto_y_con_ids(self):
        r = self.s.paso_a_paso()
        self.assertEqual(r["origen"], "catálogo")
        self.assertGreaterEqual(len(r["peliculas"]), 5)
        with self.assertRaises(LookupError):
            self.s.paso_a_paso(ids=[1, 2, 99999])
        with self.assertRaises(ValueError):
            self.s.paso_a_paso(ids=[1, 1, 2])

    def test_paso_a_paso_personalizado_conjuntos(self):
        caso = {"modo": "conjuntos", "items": [
            {"nombre": "A", "contenido": "1, 2, 3, 4, 5, 6"},
            {"nombre": "B", "contenido": "1, 2, 3, 4, 5, 7"},
            {"nombre": "C", "contenido": "20, 21, 22"},
        ]}
        r = self.s.paso_a_paso(personalizado=caso, b=4, r=3)
        self.assertEqual(r["origen"], "personalizado")
        self.assertEqual([p["titulo"] for p in r["peliculas"]], ["A", "B", "C"])
        self.assertAlmostEqual(r["estimaciones"][0]["jaccard_real"], 5 / 7, places=3)  # A y B

    def test_paso_a_paso_personalizado_textos(self):
        caso = {"modo": "textos", "k": 2, "items": [
            {"nombre": "T1", "contenido": "la nube permite alquilar recursos"},
            {"nombre": "T2", "contenido": "la nube permite rentar recursos"},
        ]}
        r = self.s.paso_a_paso(personalizado=caso)
        self.assertEqual(r["parejas_totales"], 1)

    def test_personalizado_invalido(self):
        with self.assertRaises(ValueError):
            self.s.paso_a_paso(personalizado={"modo": "conjuntos", "items": [{"contenido": "a"}]})  # solo 1 elemento
        with self.assertRaises(ValueError):
            self.s.paso_a_paso(personalizado={"modo": "raro", "items": [{"contenido": "a"}, {"contenido": "b"}]})
        with self.assertRaises(ValueError):
            self.s.paso_a_paso(personalizado={"modo": "conjuntos", "items": [{"contenido": "a"}, {"contenido": " , "}]})

    def test_comparar_valida_y_guarda_en_cache(self):
        r1 = self.s.comparar([[20, 5], [50, 2]], umbral=0.5, tamanos=[50, 100])
        self.assertEqual(len(r1["resultados"]), 2)
        self.assertEqual(r1["origen_resultado"], "calculada")
        r2 = self.s.comparar([[20, 5], [50, 2]], umbral=0.5, tamanos=[50, 100])
        self.assertEqual(r2["origen_resultado"], "en_memoria")  # la segunda vez no se recalcula
        self.assertEqual(r1["resultados"], r2["resultados"])
        with self.assertRaises(ValueError):
            self.s.comparar([[20, 5]] * 5)  # demasiadas configuraciones
        with self.assertRaises(ValueError):
            self.s.comparar([[20, 5]], tamanos=[1000])  # más películas de las que hay
        with self.assertRaises(ValueError):
            self.s.comparar([[20]])  # par incompleto

    def test_comparar_tamanos_por_defecto(self):
        r = self.s.comparar([[20, 5]], umbral=0.5)
        self.assertEqual([x["n_peliculas"] for x in r["resultados"]], [50, 100, 200])

    def test_cargar_servicio_sin_movielens_usa_sinteticos(self):
        s = cargar_servicio("/ruta/que/no/existe")
        self.assertIn("sintéticos", s.info()["origen_datos"])


if __name__ == "__main__":
    unittest.main()
