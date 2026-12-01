"""
Pruebas de las rutas HTTP. Necesitan fastapi y httpx instalados (pip install -r requirements-dev.txt);
si no están, se saltan solas.
"""
import importlib.util
import os
import sys
import unittest

RAIZ = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, RAIZ)

try:
    from fastapi.testclient import TestClient
    HAY_FASTAPI = True
except ImportError:
    HAY_FASTAPI = False


@unittest.skipUnless(HAY_FASTAPI, "fastapi/httpx no instalados")
class PruebasDeRutas(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["LSH_DATA_DIR"] = "/ruta/que/no/existe"  # fuerza datos sintéticos: la prueba no depende de MovieLens
        especificacion = importlib.util.spec_from_file_location("api_index", os.path.join(RAIZ, "api", "index.py"))
        modulo = importlib.util.module_from_spec(especificacion)
        especificacion.loader.exec_module(modulo)
        cls.cliente = TestClient(modulo.app)

    def test_salud_con_y_sin_prefijo(self):
        self.assertEqual(self.cliente.get("/api/health").json(), {"ok": True})
        self.assertEqual(self.cliente.get("/health").json(), {"ok": True})

    def test_catalogo_y_parecidas(self):
        r = self.cliente.get("/api/peliculas", params={"q": "parecida", "limite": 3})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()["peliculas"]), 3)
        r = self.cliente.get("/api/peliculas/1/parecidas", params={"b": 20, "r": 5, "umbral": 0.5})
        self.assertEqual(r.status_code, 200)

    def test_404_y_400(self):
        self.assertEqual(self.cliente.get("/api/peliculas/999999/parecidas").status_code, 404)
        self.assertEqual(self.cliente.get("/api/peliculas/1/parecidas", params={"b": 0}).status_code, 400)

    def test_paso_a_paso(self):
        r = self.cliente.post("/api/paso-a-paso", json={})
        self.assertEqual(r.status_code, 200)
        self.assertIn("bandas", r.json())
        caso = {"personalizado": {"modo": "conjuntos", "items": [{"nombre": "A", "contenido": "1,2,3"}, {"nombre": "B", "contenido": "2,3,4"}]}}
        self.assertEqual(self.cliente.post("/api/paso-a-paso", json=caso).status_code, 200)

    def test_calculadoras_B1_a_B4(self):
        r = self.cliente.post("/api/calculadora/jaccard", json={"a": "a,b,c,d", "b": "c,d,e,f"})
        self.assertAlmostEqual(r.json()["jaccard"], 1 / 3)
        r = self.cliente.post("/api/calculadora/shingles", json={
            "texto1": "la nube permite alquilar recursos por demanda", "texto2": "la nube permite rentar recursos por demanda", "k": 3})
        self.assertAlmostEqual(r.json()["jaccard"], 0.25)
        r = self.cliente.get("/api/teoria/curva-s", params={"b": 20, "r": 5, "s": 0.8})
        self.assertAlmostEqual(r.json()["consulta"]["p"], 0.99964, places=5)
        r = self.cliente.post("/api/calculadora/hiperplanos", json={"v1": [1, 0], "v2": [1, 1]})
        self.assertAlmostEqual(r.json()["prob_mismo_lado"], 0.75)

    def test_comparar(self):
        r = self.cliente.post("/api/comparar", json={"configuraciones": [[20, 5]], "umbral": 0.5, "tamanos": [50]})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["resultados"][0]["n_peliculas"], 50)


if __name__ == "__main__":
    unittest.main()
