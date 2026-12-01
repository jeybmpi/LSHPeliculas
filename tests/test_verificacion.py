"""
Pruebas del núcleo de LSH.

Los casos B1 a B4 son los del enunciado del mini-proyecto. Las demás pruebas son variaciones
propias, porque el docente usará casos parecidos, no los mismos.

Ejecutar desde la carpeta del proyecto:   python -m unittest discover -s tests -v
"""
import os
import sys
import tempfile
import unittest

import numpy as np

# Permite importar el paquete lsh sin instalarlo
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from lsh import core
from lsh.datos import cargar_movielens_100k, extraer_anio, generar_peliculas_sinteticas


class CasosDelEnunciado(unittest.TestCase):
    """Casos B1 a B4 del punto 5 del PDF."""

    def test_B1_jaccard(self):
        # {a,b,c,d} y {c,d,e,f}: comparten 2 de 6 elementos distintos -> 1/3
        self.assertAlmostEqual(core.jaccard({"a", "b", "c", "d"}, {"c", "d", "e", "f"}), 1 / 3)

    def test_B2_shingles_de_palabras(self):
        t1 = "la nube permite alquilar recursos por demanda"
        t2 = "la nube permite rentar recursos por demanda"
        s1, s2 = core.shingles_palabras(t1, 3), core.shingles_palabras(t2, 3)
        self.assertEqual(len(s1), 5)
        self.assertEqual(len(s2), 5)
        # Comparten 2 shingles de 8 distintos -> 0,25
        self.assertAlmostEqual(core.jaccard(s1, s2), 0.25)

    def test_B3_umbral_y_probabilidad(self):
        self.assertAlmostEqual(core.umbral_aprox(20, 5), 0.549, places=3)
        self.assertAlmostEqual(core.prob_candidato(0.8, 20, 5), 0.99964, places=5)

    def test_B4_hiperplanos(self):
        self.assertAlmostEqual(core.angulo_grados((1, 0), (1, 1)), 45.0)
        self.assertAlmostEqual(core.prob_mismo_lado((1, 0), (1, 1)), 0.75)


class VariacionesPropias(unittest.TestCase):
    """Otros casos para comprobar que no está programado solo para los ejemplos."""

    def test_jaccard_bordes(self):
        self.assertEqual(core.jaccard({1, 2}, {1, 2}), 1.0)  # iguales
        self.assertEqual(core.jaccard({1, 2}, {3, 4}), 0.0)  # disjuntos
        self.assertEqual(core.jaccard(set(), set()), 1.0)  # ambos vacíos
        self.assertEqual(core.jaccard({1}, set()), 0.0)  # uno vacío

    def test_shingles_texto_corto_y_con_tildes(self):
        self.assertEqual(core.shingles_palabras("hola mundo", 3), {"hola mundo"})  # menos de k palabras
        self.assertEqual(core.shingles_palabras("", 3), set())
        # Las tildes y mayúsculas no cambian el resultado
        self.assertEqual(core.shingles_palabras("La Nube, PERMITE alquilar", 2), core.shingles_palabras("la nube permite alquilar", 2))

    def test_umbral_y_curva_en_s(self):
        # Otra configuración: b=10, r=10 -> umbral (1/10)^(1/10) ≈ 0,794
        self.assertAlmostEqual(core.umbral_aprox(10, 10), 0.794, places=3)
        # La curva sube cuando sube s, y en s=0 y s=1 vale 0 y 1
        self.assertEqual(core.prob_candidato(0.0, 20, 5), 0.0)
        self.assertEqual(core.prob_candidato(1.0, 20, 5), 1.0)
        self.assertLess(core.prob_candidato(0.3, 20, 5), core.prob_candidato(0.6, 20, 5))

    def test_hiperplanos_otros_angulos(self):
        self.assertAlmostEqual(core.prob_mismo_lado((1, 0), (1, 0)), 1.0)  # mismo vector
        self.assertAlmostEqual(core.prob_mismo_lado((1, 0), (0, 1)), 0.5)  # perpendiculares
        self.assertAlmostEqual(core.prob_mismo_lado((1, 0), (-1, 0)), 0.0)  # opuestos

    def test_minhash_estima_jaccard(self):
        a, b = core.crear_funciones_hash(300, semilla=3)
        A, B = set(range(0, 100)), set(range(50, 150))  # Jaccard real = 50/150 = 1/3
        estimado = core.estimar_jaccard(core.firma_minhash(A, a, b), core.firma_minhash(B, a, b))
        self.assertAlmostEqual(estimado, 1 / 3, delta=0.1)

    def test_firmas_iguales_para_conjuntos_iguales(self):
        a, b = core.crear_funciones_hash(50)
        self.assertEqual(core.estimar_jaccard(core.firma_minhash({1, 2, 3}, a, b), core.firma_minhash({3, 2, 1}, a, b)), 1.0)

    def test_lsh_encuentra_pareja_parecida_y_no_la_distinta(self):
        a, b = core.crear_funciones_hash(100)
        base = set(range(100))
        parecido = set(range(5, 105))  # Jaccard = 95/105 ≈ 0,90
        distinto = set(range(1000, 1100))  # Jaccard = 0
        firmas = {i: core.firma_minhash(c, a, b) for i, c in enumerate([base, parecido, distinto])}
        candidatas = core.construir_indice(firmas, b=20, r=5).parejas_candidatas()
        self.assertIn((0, 1), candidatas)
        self.assertNotIn((0, 2), candidatas)
        self.assertNotIn((1, 2), candidatas)

    def test_firma_con_menos_valores_que_b_por_r_da_error(self):
        with self.assertRaises(ValueError):
            core.claves_de_banda(np.arange(10), b=20, r=5)

    def test_evaluar_candidatas(self):
        resultado = core.evaluar_candidatas(candidatas={(1, 2), (3, 4), (5, 6)}, reales={(1, 2), (7, 8)})
        self.assertEqual((resultado["vp"], resultado["fp"], resultado["fn"]), (1, 2, 1))
        self.assertAlmostEqual(resultado["precision"], 1 / 3)
        self.assertAlmostEqual(resultado["recall"], 1 / 2)

    def test_fuerza_bruta_cuenta_todas_las_parejas(self):
        conjuntos = {1: {1, 2, 3}, 2: {1, 2, 4}, 3: {9}, 4: {8}}
        parecidas, comparaciones = core.parejas_fuerza_bruta(conjuntos, umbral=0.4)
        self.assertEqual(comparaciones, 6)  # 4 elementos -> 4*3/2 parejas
        self.assertEqual(set(parecidas), {(1, 2)})


class PruebasDeDatos(unittest.TestCase):
    def test_extraer_anio(self):
        self.assertEqual(extraer_anio("Toy Story (1995)"), 1995)
        self.assertIsNone(extraer_anio("Sin año"))

    def test_cargar_movielens_con_archivos_de_mentira(self):
        """Crea un u.data y un u.item diminutos con el mismo formato que MovieLens."""
        with tempfile.TemporaryDirectory() as carpeta:
            with open(os.path.join(carpeta, "u.data"), "w", encoding="latin-1") as f:
                # usuario, película, nota, fecha
                f.write("1\t1\t5\t0\n2\t1\t4\t0\n3\t1\t2\t0\n1\t2\t5\t0\n")
            with open(os.path.join(carpeta, "u.item"), "w", encoding="latin-1") as f:
                f.write("1|Toy Story (1995)|01-Jan-1995||http://x|0\n2|Película B (1996)|01-Jan-1996||http://y|0\n")
            pelis = cargar_movielens_100k(carpeta, calificacion_minima=4, min_usuarios=1)
            self.assertEqual(pelis[1].usuarios, frozenset({1, 2}))  # el usuario 3 puso 2: no cuenta
            self.assertEqual(pelis[1].anio, 1995)
            self.assertEqual(pelis[2].usuarios, frozenset({1}))
            # Con min_usuarios=2 la película 2 se descarta
            self.assertNotIn(2, cargar_movielens_100k(carpeta, 4, min_usuarios=2))

    def test_datos_sinteticos_plantan_parejas_parecidas(self):
        pelis, plantadas = generar_peliculas_sinteticas(n_peliculas=100, n_grupos_parecidos=5)
        self.assertEqual(len(pelis), 100)
        self.assertEqual(len(plantadas), 5)
        for x, y in plantadas:
            self.assertGreater(core.jaccard(pelis[x].usuarios, pelis[y].usuarios), 0.7)


if __name__ == "__main__":
    unittest.main()
