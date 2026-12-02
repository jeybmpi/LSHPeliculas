"""
Pipeline: junta las piezas de core.py en las tres cosas que muestra la aplicación.

    1. BuscadorPeliculas ... dada una película, devuelve las parecidas usando LSH.
    2. paso_a_paso() ....... explica con 2 a 25 películas cómo se llega a las candidatas.
    3. comparar() .......... LSH contra revisar todas las parejas (candidatas, aciertos, tiempo).

Todas las funciones devuelven diccionarios y listas simples (JSON), para que la API los envíe tal cual
a la interfaz web.
"""
from __future__ import annotations

import random
import time

from . import core
from .datos import Pelicula


# ======================================================================
# 1. BUSCADOR: "dame las películas parecidas a esta"
# ======================================================================
class BuscadorPeliculas:
    """Construye las firmas y el índice LSH una sola vez, y luego responde búsquedas."""

    def __init__(self, peliculas: dict[int, Pelicula], b: int = 40, r: int = 3, semilla: int = 7):
        self.peliculas = peliculas
        self.b, self.r = b, r
        self.conjuntos = {i: p.usuarios for i, p in peliculas.items()}
        # Una firma por película, de b*r valores
        self.a, self.b_hash = core.crear_funciones_hash(b * r, semilla)
        self.firmas = {i: core.firma_minhash(c, self.a, self.b_hash) for i, c in self.conjuntos.items()}
        self.indice = core.construir_indice(self.firmas, b, r)

    def parecidas_a(self, id_pelicula: int, umbral: float = 0.3, maximo: int = 10) -> dict:
        """Películas parecidas a `id_pelicula`: candidatas de LSH, verificadas con Jaccard real."""
        # 1) LSH propone candidatas mirando solo los cubos de esta película
        candidatas = self.indice.candidatas_de(self.firmas[id_pelicula], excluir=id_pelicula)
        # 2) Verificamos cada candidata con el Jaccard real (así no quedan falsos positivos)
        resultados = []
        for otra in candidatas:
            j = core.jaccard(self.conjuntos[id_pelicula], self.conjuntos[otra])
            if j >= umbral:
                resultados.append({"id": otra, "titulo": self.peliculas[otra].titulo, "jaccard": round(j, 4)})
        resultados.sort(key=lambda x: -x["jaccard"])
        return {
            "pelicula": {"id": id_pelicula, "titulo": self.peliculas[id_pelicula].titulo},
            "candidatas_revisadas": len(candidatas),  # lo que LSH nos obligó a verificar...
            "total_peliculas": len(self.peliculas) - 1,  # ...frente a lo que habría que revisar sin LSH
            "parecidas": resultados[:maximo],
        }


def buscar_ids_por_titulo(peliculas: dict[int, Pelicula], fragmentos: list[str]) -> list[int]:
    """Para cada fragmento de texto, el id de la primera película cuyo título lo contiene."""
    ids = []
    for fragmento in fragmentos:
        for id_pelicula, p in peliculas.items():
            if fragmento.lower() in p.titulo.lower() and id_pelicula not in ids:
                ids.append(id_pelicula)
                break
    return ids


# ======================================================================
# 2. MODO PASO A PASO
# ======================================================================
def paso_a_paso(peliculas: dict[int, Pelicula], ids: list[int], b: int = 4, r: int = 3, semilla: int = 7) -> dict:
    """Explica todo el proceso con un grupo de películas (2 a 25) y una firma de b*r valores."""
    if not 2 <= len(ids) <= 25:
        raise ValueError("El paso a paso admite entre 2 y 25 películas o elementos")
    n = b * r
    conjuntos = {i: peliculas[i].usuarios for i in ids}
    a, b_hash = core.crear_funciones_hash(n, semilla)

    # Firmas completas (n valores por película)
    firmas = {i: core.firma_minhash(conjuntos[i], a, b_hash) for i in ids}
    etapa_firmas = {i: [int(v) for v in firmas[i]] for i in ids}

    # ETAPA 1: cada película es un conjunto de usuarios e incluye su firma completa
    etapa_peliculas = [
        {
            "id": i,
            "titulo": peliculas[i].titulo,
            "n_usuarios": len(conjuntos[i]),
            "muestra_usuarios": sorted(conjuntos[i])[:12],
            "firma": etapa_firmas[i],
        }
        for i in ids
    ]

    # ETAPA 2: Jaccard REAL entre todas las parejas
    jaccard_real = {(x, y): core.jaccard(conjuntos[x], conjuntos[y]) for x in ids for y in ids if x < y}
    etapa_jaccard = {"ids": ids, "matriz": [[round(1.0 if x == y else jaccard_real[tuple(sorted((x, y)))], 4) for y in ids] for x in ids]}

    # ETAPA 3: ejemplo detallado de cómo se calculan las primeras funciones hash sobre la primera película
    primera = ids[0]
    usuarios = sorted(conjuntos[primera])
    valores = [(u, int((int(a[0]) * core.huella(u) + int(b_hash[0])) % core.PRIMO)) for u in usuarios]
    usuario_min, valor_min = min(valores, key=lambda par: par[1])
    etapa_hash = {
        "pelicula_id": primera,
        "formula": "h(x) = (a * x + b) mod 2147483647",
        "a": int(a[0]),
        "b": int(b_hash[0]),
        "primeros_valores": [{"usuario": u, "h": v} for u, v in valores[:8]],
        "usuario_del_minimo": usuario_min,
        "valor_minimo": valor_min,
    }

    # Fórmulas de todas las funciones hash para mostrar en la animación del Paso 2
    formulas_hash = [{"fila": k + 1, "a": int(a[k]), "b": int(b_hash[k])} for k in range(n)]

    # ETAPA 5: Jaccard estimado con las firmas, comparado con el real
    etapa_estimaciones = []
    estimado_por_par: dict[tuple[int, int], float] = {}
    for (x, y), real in jaccard_real.items():
        iguales = [int(k) for k in range(n) if firmas[x][k] == firmas[y][k]]
        est = round(len(iguales) / n, 4)
        estimado_por_par[(x, y)] = est
        etapa_estimaciones.append(
            {"par": [x, y], "jaccard_real": round(real, 4), "jaccard_estimado": est, "posiciones_iguales": iguales}
        )

    # ETAPA 6: bandas y cubos
    etapa_bandas = []
    cubos_con_colision = []
    claves_por_pelicula = {i: core.claves_de_banda(firmas[i], b, r) for i in ids}
    for banda in range(b):
        cubos: dict[tuple, list] = {}
        for i in ids:
            _num_banda, valores_banda = claves_por_pelicula[i][banda]
            cubos.setdefault(valores_banda, []).append(i)

        trozos = [
            {
                "pelicula_id": i,
                "titulo": peliculas[i].titulo,
                "valores": [int(v) for v in claves_por_pelicula[i][banda][1]],
            }
            for i in ids
        ]

        etapa_bandas.append(
            {
                "banda": banda + 1,
                "filas": [banda * r + 1, (banda + 1) * r],
                "trozos": trozos,
                "valores_por_pelicula": {i: list(claves_por_pelicula[i][banda][1]) for i in ids},
                "cubos": [{"valores": list(v), "peliculas": p} for v, p in cubos.items()],
                "colisiones": [p for p in cubos.values() if len(p) > 1],
            }
        )

        for clave_cubo, lista_ids in cubos.items():
            if len(lista_ids) > 1:
                cubos_con_colision.append(
                    {
                        "banda": banda + 1,
                        "clave": [int(v) for v in clave_cubo],
                        "peliculas": [peliculas[pid].titulo for pid in lista_ids],
                    }
                )

    # ETAPA 7: parejas candidatas, con la razón (en qué bandas coinciden) y su Jaccard real y estimado
    indice = core.construir_indice(firmas, b, r)
    candidatas = indice.parejas_candidatas()
    etapa_candidatas = []
    for x, y in sorted(candidatas):
        bandas_comunes = [k + 1 for k in range(b) if claves_por_pelicula[x][k] == claves_por_pelicula[y][k]]
        par_ordenado = tuple(sorted((x, y)))
        etapa_candidatas.append(
            {
                "par": [x, y],
                "a": peliculas[x].titulo,
                "b": peliculas[y].titulo,
                "bandas_en_comun": bandas_comunes,
                "jaccard_real": round(jaccard_real[par_ordenado], 4),
                "jaccard_estimado": estimado_por_par[par_ordenado],
            }
        )

    return {
        "b": b,
        "r": r,
        "n_funciones": n,
        "parametros": {"b": b, "r": r, "n_hashes": n, "umbral_aprox": round(core.umbral_aprox(b, r), 4), "semilla": semilla},
        "peliculas": etapa_peliculas,
        "jaccard_real": etapa_jaccard,
        "ejemplo_hash": etapa_hash,
        "formulas_hash": formulas_hash,
        "firmas": etapa_firmas,
        "estimaciones": etapa_estimaciones,
        "bandas": etapa_bandas,
        "cubos_con_colision": cubos_con_colision,
        "candidatas": etapa_candidatas,
        "parejas_totales": len(jaccard_real),
    }


# ======================================================================
# 3. COMPARACIÓN CONTRA REVISAR TODAS LAS PAREJAS
# ======================================================================
def comparar(
    peliculas: dict[int, Pelicula],
    configuraciones: list[tuple[int, int]],
    umbral_objetivo: float = 0.4,
    tamanos: list[int] | None = None,
    semilla: int = 7,
) -> dict:
    """Compara LSH con fuerza bruta para varios tamaños de banco y varias configuraciones (b, r)."""
    ids_todos = sorted(peliculas)
    tamanos = tamanos or [len(ids_todos)]
    azar = random.Random(semilla)
    resultados = []

    for tamano in tamanos:
        ids = sorted(azar.sample(ids_todos, min(tamano, len(ids_todos))))
        conjuntos = {i: peliculas[i].usuarios for i in ids}
        total_parejas = len(ids) * (len(ids) - 1) // 2

        t0 = time.perf_counter()
        reales, comparaciones = core.parejas_fuerza_bruta(conjuntos, umbral_objetivo)
        seg_bruta = time.perf_counter() - t0
        reales_set = set(reales)

        filas = []
        for b, r in configuraciones:
            t0 = time.perf_counter()
            a, b_hash = core.crear_funciones_hash(b * r, semilla)
            firmas = {i: core.firma_minhash(conjuntos[i], a, b_hash) for i in ids}
            seg_firmas = time.perf_counter() - t0

            t0 = time.perf_counter()
            candidatas = core.construir_indice(firmas, b, r).parejas_candidatas()
            seg_indice = time.perf_counter() - t0

            t0 = time.perf_counter()
            encontradas = {p for p in candidatas if core.jaccard(conjuntos[p[0]], conjuntos[p[1]]) >= umbral_objetivo}
            seg_verif = time.perf_counter() - t0

            seg_total = seg_firmas + seg_indice + seg_verif
            metricas = core.evaluar_candidatas(candidatas, reales_set)
            filas.append(
                {
                    "b": b,
                    "r": r,
                    "n_hashes": b * r,
                    "umbral_aprox": round(core.umbral_aprox(b, r), 4),
                    "candidatas": len(candidatas),
                    "pct_de_todas_las_parejas": round(100 * len(candidatas) / total_parejas, 3) if total_parejas else 0.0,
                    "parecidas_encontradas": len(encontradas),
                    "parecidas_reales": len(reales_set),
                    "recall": round(metricas["recall"], 4),
                    "falsos_positivos": metricas["fp"],
                    "falsos_negativos": metricas["fn"],
                    "seg_firmas": round(seg_firmas, 4),
                    "seg_indice": round(seg_indice, 4),
                    "seg_verificacion": round(seg_verif, 4),
                    "seg_total": round(seg_total, 4),
                    "aceleracion": round(seg_bruta / seg_total, 2) if seg_total else None,
                }
            )

        resultados.append(
            {
                "n_peliculas": len(ids),
                "total_parejas": total_parejas,
                "fuerza_bruta": {"comparaciones": comparaciones, "parecidas": len(reales_set), "segundos": round(seg_bruta, 4)},
                "configuraciones": filas,
            }
        )

    return {"umbral_objetivo": umbral_objetivo, "resultados": resultados}