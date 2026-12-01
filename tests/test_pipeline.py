"""Pruebas del pipeline (buscador, paso a paso y comparación) con datos sintéticos."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from lsh import core
from lsh.datos import generar_peliculas_sinteticas
from lsh.pipeline import BuscadorPeliculas, buscar_ids_por_titulo, comparar, paso_a_paso


class PruebasBuscador(unittest.TestCase):
    def setUp(self):
        self.pelis, self.plantadas = generar_peliculas_sinteticas(n_peliculas=200, n_grupos_parecidos=8)

    def test_encuentra_la_pareja_plantada(self):
        buscador = BuscadorPeliculas(self.pelis, b=20, r=5)
        encontradas = 0
        for x, y in self.plantadas:
            ids = [p["id"] for p in buscador.parecidas_a(x, umbral=0.5)["parecidas"]]
            encontradas += y in ids
        self.assertEqual(encontradas, len(self.plantadas))

    def test_revisa_muchas_menos_que_todas(self):
        buscador = BuscadorPeliculas(self.pelis, b=20, r=5)
        x, _ = next(iter(self.plantadas))
        r = buscador.parecidas_a(x)
        self.assertLess(r["candidatas_revisadas"], r["total_peliculas"] / 4)

    def test_resultados_ordenados_y_sin_la_propia_pelicula(self):
        buscador = BuscadorPeliculas(self.pelis, b=40, r=3)
        x, _ = next(iter(self.plantadas))
        res = buscador.parecidas_a(x, umbral=0.1)["parecidas"]
        self.assertNotIn(x, [p["id"] for p in res])
        self.assertEqual([p["jaccard"] for p in res], sorted((p["jaccard"] for p in res), reverse=True))

    def test_buscar_por_titulo(self):
        ids = buscar_ids_por_titulo(self.pelis, ["parecida 1", "no existe"])
        self.assertEqual(ids, [1])


class PruebasPasoAPaso(unittest.TestCase):
    def setUp(self):
        self.pelis, self.plantadas = generar_peliculas_sinteticas(n_peliculas=50, n_grupos_parecidos=3)
        x, y = sorted(self.plantadas)[0]
        self.ids = [x, y, 30, 31, 32]

    def test_tiene_todas_las_etapas(self):
        res = paso_a_paso(self.pelis, self.ids, b=4, r=3)
        for etapa in ["peliculas", "jaccard_real", "ejemplo_hash", "firmas", "estimaciones", "bandas", "candidatas"]:
            self.assertIn(etapa, res)
        self.assertEqual(len(res["bandas"]), 4)
        self.assertEqual(res["parejas_totales"], 10)  # 5 películas -> 10 parejas

    def test_valor_del_ejemplo_hash_coincide_con_la_firma(self):
        res = paso_a_paso(self.pelis, self.ids, b=4, r=3)
        primera = res["ejemplo_hash"]["pelicula_id"]
        self.assertEqual(res["ejemplo_hash"]["valor_minimo"], res["firmas"][primera][0])

    def test_candidatas_coinciden_con_el_nucleo(self):
        res = paso_a_paso(self.pelis, self.ids, b=4, r=3)
        a, b_hash = core.crear_funciones_hash(12, 7)
        firmas = {i: core.firma_minhash(self.pelis[i].usuarios, a, b_hash) for i in self.ids}
        esperadas = core.construir_indice(firmas, 4, 3).parejas_candidatas()
        self.assertEqual({tuple(c["par"]) for c in res["candidatas"]}, esperadas)

    def test_cada_candidata_tiene_al_menos_una_banda_en_comun(self):
        res = paso_a_paso(self.pelis, self.ids, b=4, r=3)
        for c in res["candidatas"]:
            self.assertGreaterEqual(len(c["bandas_en_comun"]), 1)

    def test_rechaza_mas_de_8_peliculas(self):
        with self.assertRaises(ValueError):
            paso_a_paso(self.pelis, list(range(1, 10)))


class PruebasComparacion(unittest.TestCase):
    def test_comparacion_basica(self):
        pelis, plantadas = generar_peliculas_sinteticas(n_peliculas=200, n_grupos_parecidos=8)
        res = comparar(pelis, [(20, 5), (50, 2)], umbral_objetivo=0.5, tamanos=[100, 200])
        self.assertEqual(len(res["resultados"]), 2)
        grande = res["resultados"][1]
        self.assertEqual(grande["total_parejas"], 200 * 199 // 2)
        self.assertEqual(grande["fuerza_bruta"]["comparaciones"], grande["total_parejas"])
        c20, c50 = grande["configuraciones"]
        # r=5 es más exigente que r=2: menos candidatas
        self.assertLess(c20["candidatas"], c50["candidatas"])
        # El recall siempre está entre 0 y 1 y lo encontrado nunca supera lo real
        for c in (c20, c50):
            self.assertTrue(0 <= c["recall"] <= 1)
            self.assertLessEqual(c["parecidas_encontradas"], c["parecidas_reales"])


if __name__ == "__main__":
    unittest.main()
