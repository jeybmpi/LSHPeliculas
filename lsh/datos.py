"""
Carga de datos: cada película es el CONJUNTO de usuarios a los que les gustó.

Dos películas son "parecidas" si les gustaron a casi los mismos usuarios
(Jaccard alto entre sus conjuntos de usuarios).

Fuente de datos reales: MovieLens 100K
    F. Maxwell Harper y Joseph A. Konstan. 2015. "The MovieLens Datasets: History and Context".
    ACM TiiS 5(4), Artículo 19. https://doi.org/10.1145/2827872
    Descarga: https://grouplens.org/datasets/movielens/100k/
"""
from __future__ import annotations

import random
import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Pelicula:
    """Una película y el conjunto de usuarios que la calificaron bien."""

    id: int
    titulo: str
    anio: int | None
    usuarios: frozenset  # conjunto de ids de usuario (es el "conjunto" sobre el que se calcula Jaccard)


def extraer_anio(titulo: str) -> int | None:
    """Saca el año del final del título: 'Toy Story (1995)' -> 1995."""
    coincidencia = re.search(r"\((\d{4})\)\s*$", titulo)
    return int(coincidencia.group(1)) if coincidencia else None


def cargar_movielens_100k(carpeta: str, calificacion_minima: int = 4, min_usuarios: int = 10) -> dict[int, Pelicula]:
    """Lee los archivos u.data y u.item de MovieLens 100K.

    - calificacion_minima: solo cuenta a un usuario si puso esta nota o más (4 = "le gustó").
    - min_usuarios: descarta películas con muy pocos usuarios (no sirven para comparar).

    Devuelve {id_pelicula: Pelicula}.
    """
    carpeta = Path(carpeta)

    # u.data tiene una línea por calificación:  usuario <tab> película <tab> nota <tab> fecha
    usuarios_por_pelicula: dict[int, set] = defaultdict(set)
    with open(carpeta / "u.data", encoding="latin-1") as archivo:
        for linea in archivo:
            usuario, pelicula, nota, _fecha = linea.split("\t")
            if int(nota) >= calificacion_minima:
                usuarios_por_pelicula[int(pelicula)].add(int(usuario))

    # u.item tiene una línea por película, separada por '|':  id | título | fecha | ...
    peliculas: dict[int, Pelicula] = {}
    with open(carpeta / "u.item", encoding="latin-1") as archivo:
        for linea in archivo:
            campos = linea.rstrip("\n").split("|")
            id_pelicula, titulo = int(campos[0]), campos[1]
            usuarios = usuarios_por_pelicula.get(id_pelicula, set())
            if len(usuarios) < min_usuarios:
                continue
            peliculas[id_pelicula] = Pelicula(id_pelicula, titulo, extraer_anio(titulo), frozenset(usuarios))
    return peliculas


def generar_peliculas_sinteticas(
    n_peliculas: int = 300,
    n_usuarios: int = 600,
    n_grupos_parecidos: int = 10,
    cambio: float = 0.10,
    semilla: int = 1,
) -> tuple[dict[int, Pelicula], set[tuple]]:
    """Datos inventados para probar sin descargar nada.

    Crea películas con usuarios al azar y, además, `n_grupos_parecidos` parejas que SE SABE que son
    parecidas: la segunda película copia a la primera y cambia un `cambio` (10 %) de sus usuarios.

    Devuelve ({id: Pelicula}, parejas_plantadas). Las parejas plantadas son la "verdad conocida".
    """
    azar = random.Random(semilla)  # generador propio: así el resultado siempre es el mismo
    todos_los_usuarios = list(range(1, n_usuarios + 1))
    peliculas: dict[int, Pelicula] = {}
    plantadas: set[tuple] = set()

    siguiente_id = 1

    # 1) Parejas parecidas conocidas
    for _ in range(n_grupos_parecidos):
        base = set(azar.sample(todos_los_usuarios, azar.randint(40, 80)))
        copia = set(base)
        n_cambios = max(1, int(len(base) * cambio))
        copia -= set(azar.sample(sorted(copia), n_cambios))  # quita algunos usuarios...
        copia |= set(azar.sample([u for u in todos_los_usuarios if u not in base], n_cambios))  # ...y mete otros
        for conjunto in (base, copia):
            peliculas[siguiente_id] = Pelicula(siguiente_id, f"Película parecida {siguiente_id}", None, frozenset(conjunto))
            siguiente_id += 1
        plantadas.add((siguiente_id - 2, siguiente_id - 1))

    # 2) Películas sueltas con usuarios al azar (casi nunca serán parecidas entre sí)
    while len(peliculas) < n_peliculas:
        conjunto = azar.sample(todos_los_usuarios, azar.randint(10, 80))
        peliculas[siguiente_id] = Pelicula(siguiente_id, f"Película suelta {siguiente_id}", None, frozenset(conjunto))
        siguiente_id += 1

    return peliculas, plantadas
