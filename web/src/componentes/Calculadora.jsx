import { useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { fmt } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";

const dividir = (texto) =>
  texto
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export default function Calculadora() {
  // 1. Similitud de Jaccard
  const [conjuntoA, setConjuntoA] = useState("1, 2, 3, 4");
  const [conjuntoB, setConjuntoB] = useState("3, 4, 5, 6");
  const jaccard = useAccion(() => api.calcJaccard(dividir(conjuntoA), dividir(conjuntoB)));

  // 2. Shingles de palabras de dos textos
  const [texto1, setTexto1] = useState("el gato duerme en el sofá");
  const [texto2, setTexto2] = useState("el gato duerme sobre el sofá");
  const [kTexto, setKTexto] = useState("2");

  const obtenerKValido = () => {
    const parsed = parseInt(kTexto, 10);
    if (Number.isNaN(parsed) || parsed < 1) return 1;
    if (parsed > 10) return 10;
    return parsed;
  };

  const shingles = useAccion(() => {
    const kValido = obtenerKValido();
    setKTexto(String(kValido));
    return api.calcShingles(texto1, texto2, kValido);
  });

  // 3. Hiperplanos aleatorios
  const [vec1, setVec1] = useState("1, 2, -1");
  const [vec2, setVec2] = useState("2, 3, -2");
  const hiperplanos = useAccion(() =>
    api.calcHiperplanos(
      dividir(vec1).map(Number),
      dividir(vec2).map(Number)
    )
  );

  return (
    <section aria-labelledby="titulo-calc">
      <h2 id="titulo-calc">Calculadora</h2>
      <p className="intro">
        Prueba las fórmulas paso a paso con tus propios conjuntos, textos o vectores.
      </p>

      {/* --- 1. JACCARD --- */}
      <article className="tarjeta-calc">
        <h3>Similitud de Jaccard entre dos conjuntos</h3>
        <div className="fila-campos">
          <label>
            Conjunto A (separado por comas)
            <input type="text" value={conjuntoA} onChange={(e) => setConjuntoA(e.target.value)} />
          </label>
          <label>
            Conjunto B (separado por comas)
            <input type="text" value={conjuntoB} onChange={(e) => setConjuntoB(e.target.value)} />
          </label>
        </div>
        <button type="button" className="principal" onClick={jaccard.ejecutar} disabled={jaccard.cargando}>
          Calcular Jaccard
        </button>
        {jaccard.cargando && <Cargando texto="Calculando…" />}
        <ErrorCaja mensaje={jaccard.error} />
        {jaccard.datos && !jaccard.cargando && (
          <div className="resultado">
            <p>
              <strong>Jaccard: {fmt(jaccard.datos.jaccard, 4)}</strong> ({jaccard.datos.interseccion?.length ?? 0} en común de{" "}
              {jaccard.datos.union?.length ?? 0} únicos)
            </p>
            <p className="nota">Intersección: {`{${(jaccard.datos.interseccion || []).join(", ")}}`}</p>
          </div>
        )}
      </article>

      {/* --- 2. SHINGLES --- */}
      <article className="tarjeta-calc">
        <h3>Shingles de palabras de dos textos</h3>
        <div className="fila-campos">
          <label>
            Texto 1
            <textarea rows="2" value={texto1} onChange={(e) => setTexto1(e.target.value)} />
          </label>
          <label>
            Texto 2
            <textarea rows="2" value={texto2} onChange={(e) => setTexto2(e.target.value)} />
          </label>
          <label>
            Tamaño de shingle (k)
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={kTexto}
              onChange={(e) => {
                const limpio = e.target.value.replace(/\D/g, "");
                setKTexto(limpio);
              }}
              onBlur={() => {
                setKTexto(String(obtenerKValido()));
              }}
            />
            <div style={{ display: "inline-flex", gap: "4px", marginLeft: "6px" }}>
              <button
                type="button"
                aria-label="Disminuir k"
                onClick={() => setKTexto(String(Math.max(1, obtenerKValido() - 1)))}
              >
                −
              </button>
              <button
                type="button"
                aria-label="Aumentar k"
                onClick={() => setKTexto(String(Math.min(10, obtenerKValido() + 1)))}
              >
                +
              </button>
            </div>
          </label>
        </div>
        <button type="button" className="principal" onClick={shingles.ejecutar} disabled={shingles.cargando}>
          Calcular shingles
        </button>
        {shingles.cargando && <Cargando texto="Calculando shingles…" />}
        <ErrorCaja mensaje={shingles.error} />
        {shingles.datos && !shingles.cargando && (
          <div className="resultado">
            <p>
              <strong>Jaccard entre shingles: {fmt(shingles.datos.jaccard, 4)}</strong>
            </p>
            <p className="nota">
              Shingles Texto 1: {(shingles.datos.shingles1 || []).map((s) => `[${s}]`).join(" · ") || "—"}
            </p>
            <p className="nota">
              Shingles Texto 2: {(shingles.datos.shingles2 || []).map((s) => `[${s}]`).join(" · ") || "—"}
            </p>
          </div>
        )}
      </article>

      {/* --- 3. HIPERPLANOS --- */}
      <article className="tarjeta-calc">
        <h3>Similitud coseno e hiperplanos aleatorios</h3>
        <div className="fila-campos">
          <label>
            Vector 1 (componentes separados por comas)
            <input type="text" value={vec1} onChange={(e) => setVec1(e.target.value)} />
          </label>
          <label>
            Vector 2 (componentes separados por comas)
            <input type="text" value={vec2} onChange={(e) => setVec2(e.target.value)} />
          </label>
        </div>
        <button type="button" className="principal" onClick={hiperplanos.ejecutar} disabled={hiperplanos.cargando}>
          Calcular similitud
        </button>
        {hiperplanos.cargando && <Cargando texto="Calculando…" />}
        <ErrorCaja mensaje={hiperplanos.error} />
        {hiperplanos.datos && !hiperplanos.cargando && (
          <div className="resultado">
            <p>
              <strong>Similitud coseno: {fmt(hiperplanos.datos.similitud_coseno, 4)}</strong> · Ángulo:{" "}
              {fmt(hiperplanos.datos.angulo_grados, 2)}° · Prob. mismo lado del hiperplano:{" "}
              {fmt((hiperplanos.datos.probabilidad_mismo_lado ?? 0) * 100, 1)}%
            </p>
          </div>
        )}
      </article>
    </section>
  );
}