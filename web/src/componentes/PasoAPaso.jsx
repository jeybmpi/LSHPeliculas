import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import EtapasPasoAPaso from "./Etapas.jsx";

const MINIMO_PROPIO = 2;
const MAXIMO_PROPIO = 8;

const CASO_INICIAL = {
  modo: "textos",
  k: 3,
  items: [
    { nombre: "Texto 1", contenido: "la nube permite alquilar recursos por demanda" },
    { nombre: "Texto 2", contenido: "la nube permite rentar recursos por demanda" },
  ],
};

export default function PasoAPaso({ contextoBusqueda }) {
  const [fuente, setFuente] = useState("catalogo");
  const [idsCatalogo, setIdsCatalogo] = useState([]);
  const [peliculaObjetivo, setPeliculaObjetivo] = useState(null);
  const [b, setB] = useState(40);
  const [r, setR] = useState(3);
  const [propio, setPropio] = useState(CASO_INICIAL);
  const [tiempoLocalMs, setTiempoLocalMs] = useState(null);
  const { datos, error, cargando, ejecutar } = useAccion(api.pasoAPaso);

  async function medirYEjecutar(payload, tiempoExterno = null) {
    const t0 = performance.now();
    const res = await ejecutar(payload);
    const duracion = performance.now() - t0;
    setTiempoLocalMs(tiempoExterno ?? res?.tiempo_ms ?? duracion);
    return res;
  }

  // Carga inicial por defecto si aún no se ha buscado ninguna película
  useEffect(() => {
    if (!contextoBusqueda) {
      medirYEjecutar({ b, r }).then((resultado) => {
        if (resultado?.peliculas) {
          setIdsCatalogo(resultado.peliculas.map((p) => p.id));
        }
      });
    }
  }, []);

  // Sincroniza automáticamente con la película buscada + hasta 7 parecidas (límite máximo de 8 de la API)
  useEffect(() => {
    if (!contextoBusqueda?.pelicula) return;

    async function cargarDesdeBusqueda() {
      const { pelicula, parecidas, tiempoMs } = contextoBusqueda;
      const bActual = contextoBusqueda.b ?? b;
      const rActual = contextoBusqueda.r ?? r;

      setB(bActual);
      setR(rActual);
      setPeliculaObjetivo(pelicula);

      const ids = [pelicula.id];
      for (const p of parecidas) {
        if (ids.length >= 8) break;
        if (!ids.includes(p.id)) {
          ids.push(p.id);
        }
      }

      if (ids.length < 2) {
        try {
          const extra = await api.peliculas("", 5);
          for (const p of extra) {
            if (!ids.includes(p.id)) {
              ids.push(p.id);
              break;
            }
          }
        } catch {
          // Ignora si falla la consulta auxiliar
        }
      }

      if (ids.length >= 2) {
        setFuente("catalogo");
        setIdsCatalogo(ids);
        await medirYEjecutar({ ids, b: bActual, r: rActual }, tiempoMs ?? null);
      }
    }

    cargarDesdeBusqueda();
  }, [contextoBusqueda]);

  function ejecutarCatalogo() {
    medirYEjecutar({ ids: idsCatalogo.length >= 2 ? idsCatalogo : undefined, b, r });
  }

  function ejecutarPropio() {
    setPeliculaObjetivo(null);
    medirYEjecutar({ b, r, personalizado: { modo: propio.modo, k: propio.k, items: propio.items } });
  }

  // ----- edición del caso propio -----
  const cambiarItem = (indice, campo, valor) =>
    setPropio({ ...propio, items: propio.items.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)) });
  const agregarItem = () => setPropio({ ...propio, items: [...propio.items, { nombre: "", contenido: "" }] });
  const quitarItem = (indice) => setPropio({ ...propio, items: propio.items.filter((_, i) => i !== indice) });

  return (
    <section aria-labelledby="titulo-paso">
      <h2 id="titulo-paso">Paso a paso</h2>
      <p className="intro">
        Recorre las 5 etapas de LSH para tu búsqueda: de qué conjuntos de usuarios parte, cómo calcula cada firma MinHash, cómo divide en bandas,
        qué cae en cada cubo y qué películas recomienda al final.
      </p>

      <div className="selector-fuente" role="group" aria-label="Con qué datos hacer el paso a paso">
        <button type="button" aria-pressed={fuente === "catalogo"} onClick={() => setFuente("catalogo")}>
          Película buscada
        </button>
        <button
          type="button"
          aria-pressed={fuente === "propio"}
          onClick={() => {
            setPeliculaObjetivo(null);
            setFuente("propio");
          }}
        >
          Mi propio caso
        </button>
      </div>

      {fuente === "catalogo" ? (
        <div className="controles">
          {peliculaObjetivo ? (
            <p className="resumen">
              Mostrando el paso a paso de: <strong>{peliculaObjetivo.titulo}</strong> (junto con sus {idsCatalogo.length - 1} principales coincidencias)
            </p>
          ) : (
            <p className="nota">
              Mostrando ejemplo por defecto. Busca una película en <strong>Buscar parecidas</strong> para ver su recorrido real aquí.
            </p>
          )}
        </div>
      ) : (
        <div className="controles">
          <div className="fila-campos">
            <label>
              Los datos son
              <select value={propio.modo} onChange={(e) => setPropio({ ...propio, modo: e.target.value })}>
                <option value="textos">Textos (se vuelven shingles de palabras)</option>
                <option value="conjuntos">Conjuntos (valores separados por comas)</option>
              </select>
            </label>
            {propio.modo === "textos" && (
              <label>
                Palabras por shingle (k)
                <input type="number" min="1" max="10" value={propio.k} onChange={(e) => setPropio({ ...propio, k: Number(e.target.value) })} />
              </label>
            )}
          </div>
          {propio.items.map((item, i) => (
            <div key={i} className="item-propio">
              <label>
                Nombre
                <input type="text" value={item.nombre} placeholder={`Elemento ${i + 1}`} onChange={(e) => cambiarItem(i, "nombre", e.target.value)} />
              </label>
              <label>
                {propio.modo === "textos" ? "Texto" : "Elementos, separados por comas"}
                <textarea rows="2" value={item.contenido} onChange={(e) => cambiarItem(i, "contenido", e.target.value)} />
              </label>
              <button type="button" onClick={() => quitarItem(i)} disabled={propio.items.length <= MINIMO_PROPIO}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" onClick={agregarItem} disabled={propio.items.length >= MAXIMO_PROPIO}>
            Agregar elemento
          </button>
        </div>
      )}

      <fieldset className="parametros">
        <legend>Configuración de LSH</legend>
        <label>
          Bandas (b)
          <input type="number" min="1" value={b} onChange={(e) => setB(Number(e.target.value))} />
        </label>
        <label>
          Filas por banda (r)
          <input type="number" min="1" value={r} onChange={(e) => setR(Number(e.target.value))} />
        </label>
        <button type="button" className="principal" onClick={fuente === "catalogo" ? ejecutarCatalogo : ejecutarPropio} disabled={cargando}>
          Recalcular pasos
        </button>
      </fieldset>
      <p className="nota">
        Se usan {b > 0 && r > 0 ? b * r : "…"} funciones hash (b × r).
      </p>

      {cargando && <Cargando texto="Calculando el paso a paso…" />}
      <ErrorCaja mensaje={error} />
      {datos && !cargando && (
        <EtapasPasoAPaso
          resultado={datos}
          peliculaObjetivo={fuente === "catalogo" ? peliculaObjetivo : null}
          umbral={contextoBusqueda?.umbral ?? 0.3}
          tiempoMs={tiempoLocalMs}
        />
      )}
    </section>
  );
}