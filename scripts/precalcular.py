"""
Precalcula las comparaciones y las guarda en Supabase, junto con el catálogo.

Para qué sirve: la comparación completa tarda unos 4 segundos, y en un servidor gratuito eso puede
pasarse del tiempo máximo. Calculándola aquí, una sola vez, la API desplegada solo tiene que LEERLA.

Uso (desde la raíz del proyecto, con MovieLens en data/ml-100k):
    export SUPABASE_URL=https://xxxx.supabase.co
    export SUPABASE_SERVICE_KEY=...        # service_role o secret
    python scripts/precalcular.py
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from lsh.servicio import cargar_servicio

UMBRALES = [0.3, 0.4, 0.5]  # una comparación guardada por cada umbral de Jaccard


def main() -> int:
    servicio = cargar_servicio()
    print(f"Datos: {servicio.origen} ({len(servicio.peliculas)} películas)")
    if "sintéticos" in servicio.origen:
        print("AVISO: no se encontró MovieLens; se guardarían datos inventados. Pon u.data y u.item en data/ml-100k/.")
        return 1
    if servicio.almacen.nombre != "supabase":
        print("No hay Supabase configurado (faltan SUPABASE_URL y SUPABASE_SERVICE_KEY): no hay dónde guardar.")
        print(servicio.almacen.diagnostico()["detalle"])
        return 1

    diagnostico = servicio.diagnostico_almacen()
    print(f"Supabase: {diagnostico['detalle']} (clave: {diagnostico.get('rol_de_la_clave')})")
    if not diagnostico["ok"]:
        return 1

    print(f"Catálogo subido: {servicio.almacen.sincronizar_catalogo(servicio.peliculas)} películas")
    for umbral in UMBRALES:
        resultado = servicio.comparar(umbral=umbral, forzar=True)  # forzar = calcular de nuevo y guardar
        for aviso in resultado.get("avisos", []):
            print("  AVISO:", aviso)
        print(f"Comparación con umbral {umbral}: {resultado['origen_resultado']}, {len(resultado['resultados'])} tamaños")
    print("Listo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
