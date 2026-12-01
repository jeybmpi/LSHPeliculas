<img src="web/public/favicon.svg" alt="Doble función" width="96">

# Doble función: buscador de películas parecidas con LSH

Mini-proyecto de Algoritmos para Datos Masivos, Opción B (búsqueda de vecinos aproximados).
Encuentra películas parecidas sin comparar todas las parejas: cada película es el conjunto de
usuarios a los que les gustó, y se usa minhash con bandas (Jaccard), con código propio.

## Estado del proyecto

- [x] Núcleo de LSH en Python (`lsh/core.py`) y pruebas B1–B4 (`tests/`)
- [x] Carga de datos MovieLens 100K y datos sintéticos (`lsh/datos.py`)
- [x] Pipeline: buscador, paso a paso y comparación contra fuerza bruta (`lsh/pipeline.py`)
- [x] API en FastAPI (`api/index.py`) sobre una capa de servicio probada (`lsh/servicio.py`)
- [x] Supabase: catálogo y resultados de comparación guardados (`lsh/almacen.py`, `supabase/schema.sql`)
- [x] Interfaz web en React (`web/`): buscar, paso a paso, comparación y calculadora
- [ ] Despliegue
- [ ] Carátulas de las películas
- [ ] Hiperplanos (bonificación)

## Ejecutar

    pip install -r requirements-dev.txt
    python -m unittest discover -s tests -v        # todas las pruebas
    uvicorn api.index:app --reload --port 8000      # API en http://localhost:8000/docs

Si no encuentra `data/ml-100k/`, la API arranca con datos sintéticos (lo dice en `/api/info`).
Para usar otra carpeta: variable de entorno `LSH_DATA_DIR`.

## Interfaz web (React)

Necesita Node 18 o superior. Con la API corriendo en el puerto 8000:

    cd web
    npm install
    npm run dev          # abre http://localhost:5173
    npm test             # pruebas de la lógica de la interfaz (no necesitan la API)

Vite reenvía las llamadas a `/api` hacia `http://localhost:8000`, así que no hace falta configurar CORS en desarrollo.
Pestañas: **Buscar parecidas**, **Paso a paso** (catálogo o un caso propio), **Comparación** (LSH contra todas las parejas)
y **Calculadora** (casos tipo B1 a B4 para resolver en vivo).

La identidad visual (nombre, signo, paleta y tipografía) está descrita en `web/IDENTIDAD.md`. El aspecto sale de las
variables del inicio de `web/src/estilos.css`, y las fuentes se instalan con `npm install`.

## Configurar Supabase (opcional; sin esto todo funciona, pero los resultados no se guardan)

1. Crea un proyecto gratis en supabase.com.
2. En **SQL Editor**, pega y ejecuta `supabase/schema.sql`.
3. En **Project Settings > API** copia la URL y la clave **service_role** (o *secret*). No uses la anon/publishable.
4. Copia `.env.example` como `.env` (o define las variables en tu terminal) con `SUPABASE_URL` y `SUPABASE_SERVICE_KEY`.
5. Precalcula y sube los resultados una vez: `python scripts/precalcular.py`
6. Arranca la API y abre `/api/health/db`: debe decir `"ok": true`.

La clave service_role da acceso total a la base: va solo en el servidor (variables de entorno), nunca en el código
de React ni en GitHub. Las tablas tienen RLS activo y sin políticas, así que el navegador no puede tocarlas.

## Rutas de la API

| Ruta | Para qué |
|---|---|
| `GET /api/peliculas?q=` | Buscar películas por título |
| `GET /api/peliculas/{id}/parecidas?b=&r=&umbral=` | Películas parecidas con LSH |
| `POST /api/paso-a-paso` | Paso a paso (películas del catálogo o un caso inventado) |
| `POST /api/comparar` | LSH contra fuerza bruta (usa lo guardado si existe; `forzar: true` recalcula) |
| `GET /api/health/db` | Diagnóstico de la conexión con Supabase |
| `GET /api/teoria/curva-s?b=&r=&s=` | Curva en S, umbral y probabilidad |
| `POST /api/calculadora/jaccard` · `shingles` · `hiperplanos` | Resolver en vivo casos tipo B1, B2 y B4 |

## Datos

MovieLens 100K: https://grouplens.org/datasets/movielens/100k/
Descarga el zip y deja `u.data` y `u.item` en la carpeta `data/ml-100k/`.
La licencia prohíbe redistribuir los datos sin permiso: la carpeta `data/` está en `.gitignore` y
no debe subirse a un repositorio público ni exponerse tal cual desde la API.

Cita: F. Maxwell Harper y Joseph A. Konstan. 2015. The MovieLens Datasets: History and Context.
ACM TiiS 5(4), 19. https://doi.org/10.1145/2827872

## Referencias

- Leskovec, Rajaraman y Ullman. *Mining of Massive Datasets*, cap. 3.
- Proyecto de referencia usado como guía de diseño: LSH-PlagioDocumentos (detector de plagio con LSH).
