"""
Núcleo de LSH (Locality-Sensitive Hashing) hecho desde cero.

Aquí está TODA la lógica del algoritmo. Ninguna librería de similitud
(datasketch, sklearn, etc.) se usa: solo Python y numpy para operar
con vectores de forma rápida.

Referencia: Leskovec, Rajaraman y Ullman, "Mining of Massive Datasets",
capítulo 3 (shingling, minhash y LSH por bandas).

El flujo completo es:

    elementos (conjuntos) ──► firma minhash ──► bandas ──► cubos ──► parejas candidatas
                                                                         │
                                          se verifican con Jaccard real ◄┘

Orden de este archivo:
    1. Similitud de conjuntos: Jaccard y shingles
    2. Firmas minhash
    3. LSH por bandas: cubos y parejas candidatas
    4. Teoría: umbral y probabilidad de ser candidato (curva en S)
    5. Hiperplanos aleatorios (similitud coseno)
    6. Fuerza bruta y métricas para comparar
"""
from __future__ import annotations

import hashlib
import math
import re
import unicodedata
from collections import defaultdict
from itertools import combinations

import numpy as np

# Primo de Mersenne 2^31 - 1. Lo usamos como módulo de las funciones hash.
# Es lo bastante grande para que haya pocas colisiones y lo bastante pequeño
# para que a * x + b nunca se pase de 64 bits (a, x < 2^31  =>  a * x < 2^62).
PRIMO = 2_147_483_647
_PRIMO_NP = np.uint64(PRIMO)


# ======================================================================
# 1. SIMILITUD DE CONJUNTOS: JACCARD Y SHINGLES
# ======================================================================
def jaccard(a, b) -> float:
    """Similitud de Jaccard: |A ∩ B| / |A ∪ B|.  Vale 0 si no comparten nada y 1 si son iguales."""
    a, b = set(a), set(b)
    if not a and not b:  # dos conjuntos vacíos: por convención son idénticos
        return 1.0
    return len(a & b) / len(a | b)


def normalizar(texto: str) -> str:
    """Deja el texto en minúsculas, sin tildes y con un solo espacio entre palabras."""
    texto = texto.lower()
    # NFKD separa la letra de su tilde (á -> a + ´); luego descartamos la tilde.
    texto = "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))
    # Todo lo que no sea letra o número (signos, saltos de línea...) pasa a ser un espacio.
    texto = re.sub(r"[^a-z0-9]+", " ", texto)
    return texto.strip()


def shingles_palabras(texto: str, k: int = 3) -> set[str]:
    """Conjunto de k-shingles de PALABRAS: ventanas de k palabras seguidas.

    Ejemplo con k=3:  "la nube permite alquilar"  ->  {"la nube permite", "nube permite alquilar"}
    """
    palabras = normalizar(texto).split()
    if len(palabras) < k:  # texto demasiado corto: todo el texto es un solo shingle
        return {" ".join(palabras)} if palabras else set()
    return {" ".join(palabras[i : i + k]) for i in range(len(palabras) - k + 1)}


def shingles_letras(texto: str, k: int = 5) -> set[str]:
    """Conjunto de k-shingles de LETRAS: ventanas de k caracteres seguidos."""
    texto = normalizar(texto)
    if len(texto) < k:
        return {texto} if texto else set()
    return {texto[i : i + k] for i in range(len(texto) - k + 1)}


# ======================================================================
# 2. FIRMAS MINHASH
# ======================================================================
# Idea: un conjunto muy grande se resume en una "firma" corta de n números.
# Dos conjuntos con Jaccard alto tienen firmas que coinciden en muchas posiciones.
# Propiedad clave:  P( firma_A[i] == firma_B[i] ) = Jaccard(A, B)
def huella(elemento) -> int:
    """Convierte cualquier elemento (número o texto) en un entero entre 0 y PRIMO-1."""
    if isinstance(elemento, (int, np.integer)):
        return int(elemento) % PRIMO
    resumen = hashlib.blake2b(str(elemento).encode("utf-8"), digest_size=4).digest()
    return int.from_bytes(resumen, "big") % PRIMO


def crear_funciones_hash(n: int, semilla: int = 7) -> tuple[np.ndarray, np.ndarray]:
    """Crea n funciones hash de la forma  h(x) = (a*x + b) mod PRIMO.

    Cada función simula una permutación aleatoria de las filas de la matriz.
    La semilla fija hace que los resultados se puedan repetir.
    """
    rng = np.random.default_rng(semilla)
    a = rng.integers(1, PRIMO, size=n, dtype=np.uint64)  # a != 0
    b = rng.integers(0, PRIMO, size=n, dtype=np.uint64)
    return a, b


def firma_minhash(elementos, a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Firma minhash de un conjunto: para cada función hash, el MÍNIMO valor sobre sus elementos."""
    xs = np.array([huella(e) for e in elementos], dtype=np.uint64)
    if len(xs) == 0:  # conjunto vacío: firma "neutra"
        return np.full(len(a), PRIMO, dtype=np.uint64)
    # Matriz de n_hashes filas x n_elementos columnas: valores[i, j] = h_i(elemento_j)
    valores = (a[:, None] * xs[None, :] + b[:, None]) % _PRIMO_NP
    return valores.min(axis=1)  # el mínimo de cada fila


def estimar_jaccard(firma1: np.ndarray, firma2: np.ndarray) -> float:
    """Estimación de Jaccard: la fracción de posiciones donde las dos firmas coinciden."""
    return float(np.mean(firma1 == firma2))


# ======================================================================
# 3. LSH POR BANDAS: CUBOS Y PAREJAS CANDIDATAS
# ======================================================================
# Idea: se parte la firma (n = b*r números) en b bandas de r filas.
# Si dos elementos tienen EXACTAMENTE las mismas r filas en alguna banda,
# caen en el mismo cubo y pasan a ser "pareja candidata".
# Solo se verifican las candidatas, no las n*(n-1)/2 parejas posibles.
def claves_de_banda(firma: np.ndarray, b: int, r: int) -> list[tuple]:
    """Parte la firma en b bandas de r filas. La clave de cada banda es (número de banda, sus r valores).

    Incluir el número de banda evita mezclar bandas distintas en un mismo cubo.
    """
    if len(firma) < b * r:
        raise ValueError(f"La firma tiene {len(firma)} valores y se necesitan b*r = {b * r}")
    claves = []
    for banda in range(b):
        filas = firma[banda * r : (banda + 1) * r]
        claves.append((banda, tuple(int(x) for x in filas)))
    return claves


class IndiceLSH:
    """Guarda los cubos de LSH: cada clave de banda apunta a la lista de elementos que cayeron ahí."""

    def __init__(self, b: int, r: int):
        self.b = b
        self.r = r
        self.cubos: dict[tuple, list] = defaultdict(list)

    def agregar(self, id_elemento, firma: np.ndarray) -> None:
        """Mete un elemento en un cubo por cada una de sus b bandas."""
        for clave in claves_de_banda(firma, self.b, self.r):
            self.cubos[clave].append(id_elemento)

    def cubos_con_colision(self) -> dict[tuple, list]:
        """Solo los cubos con 2 o más elementos (los que producen candidatas)."""
        return {clave: ids for clave, ids in self.cubos.items() if len(ids) > 1}

    def candidatas_de(self, firma: np.ndarray, excluir=None) -> set:
        """Elementos que comparten al menos un cubo con esta firma (sirve para buscar vecinos de UNO).

        Solo mira los b cubos de la firma, sin recorrer todo el banco. `excluir` es el propio elemento.
        """
        vecinos = set()
        for clave in claves_de_banda(firma, self.b, self.r):
            vecinos.update(self.cubos.get(clave, []))  # .get no crea cubos vacíos
        vecinos.discard(excluir)
        return vecinos

    def parejas_candidatas(self) -> set[tuple]:
        """Todas las parejas (x, y) que comparten al menos un cubo. Cada pareja sale una sola vez."""
        parejas = set()
        for ids in self.cubos_con_colision().values():
            for x, y in combinations(sorted(ids), 2):
                parejas.add((x, y))
        return parejas


def construir_indice(firmas: dict, b: int, r: int) -> IndiceLSH:
    """Atajo: crea el índice y agrega todas las firmas ({id: firma})."""
    indice = IndiceLSH(b, r)
    for id_elemento, firma in firmas.items():
        indice.agregar(id_elemento, firma)
    return indice


# ======================================================================
# 4. TEORÍA: UMBRAL Y CURVA EN S
# ======================================================================
def prob_candidato(s: float, b: int, r: int) -> float:
    """Probabilidad de que una pareja con Jaccard = s sea candidata: 1 - (1 - s^r)^b.

    Paso a paso:  s^r      = todas las r filas de UNA banda coinciden
                  1 - s^r  = esa banda NO coincide
                  (...)^b   = ninguna de las b bandas coincide
                  1 - (...) = al menos una banda coincide
    """
    return 1 - (1 - s**r) ** b


def umbral_aprox(b: int, r: int) -> float:
    """Valor de s donde la curva en S sube más rápido: aproximadamente (1/b)^(1/r)."""
    return (1 / b) ** (1 / r)


# ======================================================================
# 5. HIPERPLANOS ALEATORIOS (SIMILITUD COSENO)
# ======================================================================
# Un hiperplano al azar deja dos vectores del mismo lado con probabilidad 1 - θ/180,
# donde θ es el ángulo entre ellos (en grados).
def angulo_grados(v1, v2) -> float:
    """Ángulo en grados entre dos vectores."""
    v1, v2 = np.asarray(v1, dtype=float), np.asarray(v2, dtype=float)
    coseno = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))
    coseno = float(np.clip(coseno, -1.0, 1.0))  # evita errores de redondeo fuera de [-1, 1]
    return math.degrees(math.acos(coseno))


def prob_mismo_lado(v1, v2) -> float:
    """Probabilidad de que un hiperplano al azar deje a v1 y v2 del mismo lado: 1 - θ/180."""
    return 1 - angulo_grados(v1, v2) / 180


# ======================================================================
# 6. FUERZA BRUTA Y MÉTRICAS
# ======================================================================
def parejas_fuerza_bruta(conjuntos: dict, umbral: float) -> tuple[dict, int]:
    """Compara TODAS las parejas con Jaccard real.

    Devuelve ({(id1, id2): jaccard} solo de las que llegan al umbral, número de comparaciones hechas).
    """
    parecidas = {}
    comparaciones = 0
    for id1, id2 in combinations(sorted(conjuntos), 2):
        comparaciones += 1
        j = jaccard(conjuntos[id1], conjuntos[id2])
        if j >= umbral:
            parecidas[(id1, id2)] = j
    return parecidas, comparaciones


def evaluar_candidatas(candidatas: set, reales: set) -> dict:
    """Compara las candidatas de LSH con las parejas realmente parecidas (verdad de fuerza bruta).

    Verdadero positivo (VP): candidata y realmente parecida.
    Falso positivo   (FP): candidata pero NO parecida (trabajo de verificación desperdiciado).
    Falso negativo   (FN): parecida pero LSH NO la propuso (se perdió).
    """
    vp = len(candidatas & reales)
    fp = len(candidatas - reales)
    fn = len(reales - candidatas)
    return {
        "vp": vp,
        "fp": fp,
        "fn": fn,
        "precision": vp / (vp + fp) if (vp + fp) else 1.0,  # de lo que propone, cuánto sirve
        "recall": vp / (vp + fn) if (vp + fn) else 1.0,  # de lo que existe, cuánto encuentra
    }
