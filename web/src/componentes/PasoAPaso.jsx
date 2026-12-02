import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import EtapasPasoAPaso from "./Etapas.jsx";
import SelectorPeliculas from "./SelectorPeliculas.jsx";

const MINIMO = 2;
const MAXIMO = 8;

const CASO_INICIAL = {
  modo: "textos",
  k: 3,
  items: [
    { nombre: "Texto 1", contenido: "la nube permite alquilar recursos por demanda" },
    { nombre: "Texto 2", contenido: "la nube permite rentar recursos por demanda" },
    { nombre: "Texto 3", contenido: "el perro corre por el parque cada mañana temprano" },
  ],
};

export default function PasoAPaso({ contextoBusqueda }) {
  const [fuente, setFuente] = useState("catalogo");
  const [seleccion, setSeleccion] = useState([]);
  const [peliculaObjetivo, setPeliculaObjetivo] = useState(null);
  const [b, setB] = useState(40);
  const [r, setR] = useState(3);
  const [propio, setPropio] = useState(CASO_INICIAL);
  const { datos, error, cargando, ejecutar } = useAccion(api.pasoAPaso);

  useEffect(() => {
    if (!contextoBusqueda) {
      ejecutar({ b, r }).then((resultado) => {
        if (resultado) setSeleccion(resultado.peliculas.map((p) => ({ id: p.id, titulo: p.titulo })));
      });
    }
  }, []);

  useEffect(() => {
    if (!contextoBusqueda?.pelicula) return;

    async function cargarDesdeBusqueda() {
      const { pelicula, parecidas } = contextoBusqueda;
      const bActual = contextoBusqueda.b ?? b;
      const rActual = contextoBusqueda.r ?? r;

      setB(bActual);
      setR(rActual);
      setPeliculaObjetivo(pelicula);

      // 1. Primero va la película base buscada
      let lista = [{ id: pelicula.id, titulo: pelicula.titulo }];

      // 2. Añadimos hasta 4 películas parecidas encontradas
      for (const p of parecidas) {
        if (lista.length >= 5) break;
        if (!lista.some((item) => item.id === p.id)) {
          lista.push({ id: p.id, titulo: p.titulo });
        }
      }

      // 3. Añadimos 1 película de control que NO está en las parecidas para ver cómo LSH la filtra
      try {
        const extra = await api.peliculas("", 15);
        for (const p of extra) {
          if (lista.length >= 6) break;
          const yaEsta = lista.some((item) => item.id === p.id);
          const esParecida = parecidas.some((par) => par.id === p.id);
          if (!yaEsta && !esParecida) {
            lista.push({ id: p.id, titulo: p.titulo });
            break;
          }
        }
      } catch {
        // Continúa si falla la consulta de control
      }

      if (lista.length >= MINIMO) {
        setFuente("catalogo");
        setSeleccion(lista);
        ejecutar({ ids: lista.map((p) => p.id), b: bActual, r: rActual });
      }
    }

    cargarDesdeBusqueda();
  }, [contextoBusqueda]);

  function ejecutarCatalogo() {
    ejecutar({ ids: seleccion.map((p) => p.id), b, r });
  }

  function ejecutarPropio() {
    setPeliculaObjetivo(null);
    ejecutar({ b, r, personalizado: { modo: propio.modo, k: propio.k, items: propio.items } });
  }

  const agregar = (pelicula) => setSeleccion([...seleccion, { id: pelicula.id, titulo: pelicula.titulo }]);
  const quitar = (id) => {
    if (peliculaObjetivo?.id === id) setPeliculaObjetivo(null);
    setSeleccion(seleccion.filter((p) => p.id !== id));
  };

  const cambiarItem = (indice, campo, valor) =>
    setPropio({ ...propio, items: propio.items.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)) });
  const agregarItem = () => setPropio({ ...propio, items: [...propio.items, { nombre: "", contenido: "" }] });
  const quitarItem = (indice) => setPropio({ ...propio, items: propio.items.filter((_, i) => i !== indice) });

  return (
    <section aria-labelledby="titulo-paso">
      <h2 id="titulo-paso">Paso a paso</h2>
      <p className="intro">
        Mira cómo LSH encuentra qué películas recomendar a los usuarios: de qué conjuntos de usuarios parte, cómo calcula cada firma MinHash,
        qué cae en cada cubo (bucket) y qué recomendaciones finales supera el filtro.
      </p>

      {peliculaObjetivo && fuente === "catalogo" && (
        <p className="resumen">
          Mostrando el proceso de recomendación para quienes disfrutaron: <strong>{peliculaObjetivo.titulo}</strong> (junto con sus candidatas y una película de contraste).
        </p>
      )}

      <div className="selector-fuente" role="group" aria-label="Con qué datos hacer el paso a paso">
        <button type="button" aria-pressed={fuente === "catalogo"} onClick={() => setFuente("catalogo")}>
          Películas del catálogo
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
          <p>
            Películas analizadas ({seleccion.length} de {MAXIMO}, mínimo {MINIMO}):
          </p>
          <ul className="fichas">
            {seleccion.map((p) => (
              <li key={p.id}>
                <span>
                  {p.titulo} {peliculaObjetivo?.id === p.id ? "(Película buscada)" : ""}
                </span>
                <button type="button" onClick={() => quitar(p.id)} aria-label={`Quitar ${p.titulo}`} disabled={seleccion.length <= MINIMO}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
          {seleccion.length < MAXIMO && (
            <SelectorPeliculas onElegir={agregar} excluirIds={seleccion.map((p) => p.id)} etiqueta="Agregar otra película" />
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
              <button type="button" onClick={() => quitarItem(i)} disabled={propio.items.length <= MINIMO}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" onClick={agregarItem} disabled={propio.items.length >= MAXIMO}>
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
          Ejecutar paso a paso
        </button>
      </fieldset>
      <p className="nota">
        Se usan {b > 0 && r > 0 ? b * r : "…"} funciones hash (b × r). Con pocas, la firma es corta y la estimación es burda: sirve para ver el proceso completo.
      </p>

      {cargando && <Cargando texto="Calculando el paso a paso…" />}
      <ErrorCaja mensaje={error} />
      {datos && !cargando && (
        <EtapasPasoAPaso
          resultado={datos}
          peliculaObjetivo={fuente === "catalogo" ? peliculaObjetivo : null}
          umbral={contextoBusqueda?.umbral ?? 0.3}
        />
      )}
    </section>
  );
}