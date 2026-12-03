import { useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { combinacionOptima, fmt, fmtPct, umbralAprox } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import SelectorPeliculas from "./SelectorPeliculas.jsx";

const formatearTiempo = (ms) => {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return null;
  const val = Number(ms);
  return val >= 1000 ? `${(val / 1000).toFixed(2)} s` : `${val.toFixed(1)} ms`;
};

export default function Buscar({ onResultadoBusqueda, onIrAPasoAPaso }) {
  const [pelicula, setPelicula] = useState(null);
  const [b, setB] = useState(40);
  const [r, setR] = useState(3);
  const [k, setK] = useState(3);
  const [umbral, setUmbral] = useState(0.3);
  const [tiempoMs, setTiempoMs] = useState(null);
  const [notaOptima, setNotaOptima] = useState("");
  const { datos, error, cargando, ejecutar } = useAccion((id, parametros) => api.parecidas(id, parametros));

  function buscar(elegida = pelicula, params = { b, r, k, umbral }) {
    if (!elegida) return;
    const t0 = performance.now();
    ejecutar(elegida.id, params).then((res) => {
      const duracion = performance.now() - t0;
      const tiempoFinal = res?.tiempo_ms ?? duracion;
      setTiempoMs(tiempoFinal);

      if (res && onResultadoBusqueda) {
        onResultadoBusqueda(elegida, res.parecidas || [], {
          b: params.b,
          r: params.r,
          k: params.k,
          umbral: params.umbral,
          tiempoMs: tiempoFinal,
        });
      }
    });
  }

  function elegir(nueva) {
    setPelicula(nueva);
    buscar(nueva);
  }

  function aplicarOptima() {
    const opt = combinacionOptima({ umbral, modo: "catalogo" });
    setB(opt.b);
    setR(opt.r);
    setK(opt.k);
    setNotaOptima(
      `Combinación óptima aplicada para umbral ${fmt(umbral, 2)}: b=${opt.b}, r=${opt.r}, k=${opt.k} (umbral teórico t≈${fmt(opt.umbralReal, 2)}).`
    );
    if (pelicula) {
      buscar(pelicula, { b: opt.b, r: opt.r, k: opt.k, umbral });
    }
  }

  const revisadas = datos?.candidatas_revisadas ?? 0;
  const total = datos?.total_peliculas ?? 0;
  const tiempoTexto = formatearTiempo(tiempoMs ?? datos?.tiempo_ms ?? null);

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
          <input
            type="number"
            min="1"
            value={b}
            onChange={(e) => {
              setB(Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <label>
          Filas por banda (r)
          <input
            type="number"
            min="1"
            value={r}
            onChange={(e) => {
              setR(Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <label>
          Shingles (k)
          <input
            type="number"
            min="1"
            max="10"
            value={k}
            onChange={(e) => {
              setK(Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <label>
          Jaccard mínimo a mostrar
          <input
            type="number"
            min="0.05"
            max="1"
            step="0.05"
            value={umbral}
            onChange={(e) => {
              setUmbral(Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <button type="button" onClick={aplicarOptima} disabled={cargando} title="Calcula b, r y k óptimos para el Jaccard mínimo elegido">
          ✨ Combinación óptima
        </button>
        <button type="button" className="principal" onClick={() => buscar()} disabled={!pelicula || cargando}>
          Buscar de nuevo
        </button>
      </fieldset>

      {notaOptima && (
        <p className="nota" style={{ color: "#1a9e72", fontWeight: "bold" }}>
          {notaOptima}
        </p>
      )}

      {b > 0 && r > 0 && (
        <p className="nota">
          Con b={b}, r={r} y k={k}, LSH empieza a proponer parejas con Jaccard cerca de {fmt(umbralAprox(b, r), 2)} ({b * r} hashes). Más bandas
          o menos filas encuentran más parejas, pero revisan más candidatas.
        </p>
      )}

      {cargando && <Cargando texto="Buscando películas parecidas…" />}
      <ErrorCaja mensaje={error} />

      {!pelicula && !cargando && <p className="vacio">Busca una película por su título para empezar.</p>}

      {datos && !cargando && (
        <div className="resultado">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "0.75rem",
            }}
          >
            <p className="resumen" style={{ margin: 0 }}>
              LSH revisó <strong>{fmt(revisadas, 0)}</strong> de {fmt(total, 0)} películas ({fmtPct(total ? revisadas / total : 0, 1)}) en vez de
              compararlas todas con «{datos.pelicula.titulo}».
            </p>
            {tiempoTexto && (
              <span
                role="status"
                style={{
                  fontFamily: "monospace",
                  fontWeight: "bold",
                  fontSize: "0.88rem",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(65, 89, 210, 0.38)",
                  background: "rgba(65, 89, 210, 0.12)",
                  whiteSpace: "nowrap",
                }}
              >
                ⏱ Tiempo: {tiempoTexto}
              </span>
            )}
          </div>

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
                  <span className="valor">Jaccard {fmt(p.jaccard, 3)}</span>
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