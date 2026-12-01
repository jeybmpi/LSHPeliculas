"""
API del buscador de películas parecidas (FastAPI).

Este archivo solo conecta rutas HTTP con lsh/servicio.py; ahí está la lógica.
Se llama index.py porque Vercel busca la función Python en api/index.py.

Ejecutar en local (desde la raíz del proyecto):
    uvicorn api.index:app --reload --port 8000
y abrir http://localhost:8000/docs para probar cada ruta desde el navegador.
"""
import os
import sys
from pathlib import Path

# Permite importar el paquete lsh/ aunque este archivo viva dentro de api/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from lsh.servicio import cargar_servicio

app = FastAPI(title="Buscador de películas parecidas con LSH")

# CORS: qué páginas web pueden llamar a esta API. En producción conviene poner solo tu dominio
# en la variable de entorno CORS_ORIGINS (varios separados por comas).
origenes = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",")]
app.add_middleware(CORSMiddleware, allow_origins=origenes, allow_methods=["*"], allow_headers=["*"])

# Se carga una sola vez al arrancar: el catálogo y los datos quedan en memoria
servicio = cargar_servicio()
router = APIRouter()


def _llamar(funcion, *args, **kwargs):
    """Ejecuta un método del servicio y traduce sus errores a códigos HTTP."""
    try:
        return funcion(*args, **kwargs)
    except LookupError as error:  # película que no existe
        raise HTTPException(status_code=404, detail=str(error.args[0]) if error.args else "No encontrado")
    except ValueError as error:  # dato inválido enviado por el usuario
        raise HTTPException(status_code=400, detail=str(error))


# ---------- Formas de los cuerpos JSON que recibe la API ----------
class ItemPersonalizado(BaseModel):
    nombre: str = ""
    contenido: str


class Personalizado(BaseModel):
    modo: str = "conjuntos"  # "conjuntos" o "textos"
    k: int = 3
    items: list[ItemPersonalizado]


class PeticionPasoAPaso(BaseModel):
    ids: list[int] | None = None  # películas del catálogo; si falta, se usa el ejemplo por defecto
    b: int = 4
    r: int = 3
    semilla: int = 7
    personalizado: Personalizado | None = None  # caso inventado (reemplaza a ids)


class PeticionComparar(BaseModel):
    configuraciones: list[list[int]] | None = None  # pares [b, r]
    umbral: float = 0.4
    tamanos: list[int] | None = None
    forzar: bool = False  # True = ignorar lo guardado y recalcular (puede tardar varios segundos)


class PeticionJaccard(BaseModel):
    a: str | list[str]
    b: str | list[str]


class PeticionShingles(BaseModel):
    texto1: str
    texto2: str
    k: int = 3


class PeticionHiperplanos(BaseModel):
    v1: str | list[float]
    v2: str | list[float]


# ---------- Rutas ----------
@router.get("/health")
def salud():
    return {"ok": True}


@router.get("/health/db")
def salud_almacen():
    """Hace una consulta real a Supabase y dice qué falla (tabla, clave, URL). Útil tras desplegar."""
    return servicio.diagnostico_almacen()


@router.get("/info")
def informacion():
    return servicio.info()


@router.get("/peliculas")
def buscar_peliculas(q: str = "", limite: int = 20):
    return _llamar(servicio.catalogo, q, limite)


@router.get("/peliculas/{id_pelicula}/parecidas")
def peliculas_parecidas(id_pelicula: int, b: int = 40, r: int = 3, umbral: float = 0.3, maximo: int = 10):
    return _llamar(servicio.parecidas, id_pelicula, b, r, umbral, maximo)


@router.get("/paso-a-paso/ejemplo")
def ejemplo_paso_a_paso():
    return {"ids": servicio.ejemplo_ids()}


@router.post("/paso-a-paso")
def paso_a_paso(peticion: PeticionPasoAPaso):
    personalizado = peticion.personalizado.model_dump() if peticion.personalizado else None
    return _llamar(servicio.paso_a_paso, peticion.ids, peticion.b, peticion.r, peticion.semilla, personalizado)


@router.post("/comparar")
def comparar(peticion: PeticionComparar):
    return _llamar(servicio.comparar, peticion.configuraciones, peticion.umbral, peticion.tamanos, peticion.forzar)


@router.get("/teoria/curva-s")
def curva_s(b: int, r: int, s: float | None = None):
    return _llamar(servicio.curva_s, b, r, s)


@router.post("/calculadora/jaccard")
def calculadora_jaccard(peticion: PeticionJaccard):
    return _llamar(servicio.calc_jaccard, peticion.a, peticion.b)


@router.post("/calculadora/shingles")
def calculadora_shingles(peticion: PeticionShingles):
    return _llamar(servicio.calc_shingles, peticion.texto1, peticion.texto2, peticion.k)


@router.post("/calculadora/hiperplanos")
def calculadora_hiperplanos(peticion: PeticionHiperplanos):
    return _llamar(servicio.calc_hiperplanos, peticion.v1, peticion.v2)


# Las rutas responden con y sin el prefijo /api (Vercel enruta /api/* hacia esta función)
app.include_router(router, prefix="/api")
app.include_router(router, include_in_schema=False)
