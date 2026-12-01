-- Esquema de Supabase para el buscador de películas parecidas con LSH.
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run.
-- Es idempotente: se puede ejecutar varias veces sin perder datos.

-- Catálogo de películas: SOLO título, año y cantidad de usuarios.
-- No se guardan calificaciones ni usuarios de MovieLens (su licencia no permite redistribuirlos).
create table if not exists public.peliculas (
  id          integer primary key,
  titulo      text    not null,
  anio        integer,
  n_usuarios  integer not null
);

-- Resultados de comparación (LSH contra fuerza bruta) ya calculados.
-- `clave` es un resumen de los parámetros usados: así una misma comparación se calcula una sola vez.
create table if not exists public.comparaciones (
  id         bigint generated always as identity primary key,
  clave      text        not null unique,
  parametros jsonb       not null,
  resultado  jsonb       not null,
  creada_en  timestamptz not null default now()
);

-- Seguridad: con RLS activo y SIN políticas, el navegador (clave anon) no puede leer ni escribir.
-- Solo la API, que usa la clave service_role / secret, accede a estas tablas.
alter table public.peliculas     enable row level security;
alter table public.comparaciones enable row level security;
