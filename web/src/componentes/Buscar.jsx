import { useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { fmt, fmtPct, umbralAprox } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import SelectorPeliculas from "./SelectorPeliculas.jsx";

// Elegir una película y ver cuáles son parecidas, usando LSH.
export default function Buscar({ onResultadoBusqueda, onIrAPasoAPaso }) {
  const [pelicula, setPelicula] = useState(null);
  const [b, setB] = useState(40); // bandas
  const [r, setR] = useState(3); // filas por banda
  const [umbral, setUmbral] = useState(0.3); // Jaccard mínimo para mostrar una película como parecida
  const { datos, error, cargando, ejecutar } = useAccion((id, parametros) => api.parecidas(id, parametros));

  function buscar(elegida = pelicula) {
    if (!elegida) return;
    ejecutar(elegida.id, { b, r, umbral }).then((res) => {
      if (res && onResultadoBusqueda) {
        onResultadoBusqueda(elegida, res.parecidas || [], { b, r });
      }
    });
  }

  function elegir(nueva) {
    setPelicula(nueva);
    buscar(nueva);
  }

  const revisadas = datos?.candidatas_revisadas ?? 0;
  const total = datos?.total_peliculas ?? 0;

  return (
    <section aria-labelledby="titulo-buscar">
      <h2 id="titulo-buscar">Buscar películas parecidas</h2>
      <p className="intro">
        Elige una película. LSH propone las que les gustaron a casi los mismos usuarios, sin comparar la película con todo el catálogo.
      </p>

      <SelectorPeliculas onElegir={elegir} />
      {pelicula && (
        <p>
          Película elegida: <strong>{pelicula.titulo}</strong>{" "}
          {onIrAPasoAPaso && (
            <button type="button" onClick={onIrAPasoAPaso} style={{ marginLeft: "0.5rem" }}>
              Ver paso a paso de esta búsqueda
            </button>
          )}
        </p>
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
        <label>
          Jaccard mínimo a mostrar
          <input type="number" min="0.05" max="1" step="0.05" value={umbral} onChange={(e) => setUmbral(Number(e.target.value))} />
        </label>
        <button type="button" onClick={() => buscar()} disabled={!pelicula || cargando}>
          Buscar de nuevo
        </button>
      </fieldset>
      {b > 0 && r > 0 && (
        <p className="nota">
          Con b={b} y r={r}, LSH empieza a proponer parejas con Jaccard cerca de {fmt(umbralAprox(b, r), 2)}. Más bandas o menos filas
          encuentran más parejas, pero revisan más candidatas.
        </p>
      )}

      {cargando && <Cargando texto="Buscando películas parecidas…" />}
      <ErrorCaja mensaje={error} />

      {!pelicula && !cargando && <p className="vacio">Busca una película por su título para empezar.</p>}

      {datos && !cargando && (
        <div className="resultado">
          <p className="resumen">
            LSH revisó <strong>{fmt(revisadas, 0)}</strong> de {fmt(total, 0)} películas ({fmtPct(total ? revisadas / total : 0, 1)}) en vez de
            compararlas todas con «{datos.pelicula.titulo}».
          </p>
          {datos.parecidas.length === 0 ? (
            <p className="vacio">
              Ninguna candidata llegó a un Jaccard de {fmt(umbral, 2)}. Prueba bajar el Jaccard mínimo o usar más bandas.
            </p>
          ) : (
            <ol className="parecidas">
              {datos.parecidas.map((p) => (
                <li key={p.id}>
                  <span className="titulo-parecida">{p.titulo}</span>
                  <span className="barra" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, p.jaccard * 100)}%` }} />
                  </span>
                  <span className="valor">Jaccard {fmt(p.jaccard, 2)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="nota">
            El Jaccard mide qué parte de los usuarios que valoraron bien alguna de las dos películas coincide: 1 es idéntico, 0 no comparten ninguno.
          </p>
        </div>
      )}
    </section>
  );
}