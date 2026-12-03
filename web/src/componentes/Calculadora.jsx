import { useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { fmt } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import { CurvaS } from "./Graficos.jsx";

// Fracción matemática renderizada verticalmente (numerador sobre denominador)
function Fraccion({ num, den }) {
  return (
    <span
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        verticalAlign: "middle",
        margin: "0 3px",
        fontSize: "0.9em",
        lineHeight: 1.1,
      }}
    >
      <span style={{ borderBottom: "1px solid currentColor", padding: "0 3px" }}>{num}</span>
      <span style={{ padding: "0 3px" }}>{den}</span>
    </span>
  );
}

// Cuatro calculadoras para resolver en vivo casos como los de verificación del enunciado (B1 a B4).
// Cada una viene con los datos del caso del enunciado ya escritos.
export default function Calculadora() {
  return (
    <section aria-labelledby="titulo-calculadora">
      <h2 id="titulo-calculadora">Calculadora de casos</h2>
      <p className="intro">
        Escribe cualquier caso y la API lo resuelve con el código propio. Los valores iniciales son los casos B1 a B4 del enunciado.
      </p>
      <TarjetaJaccard />
      <TarjetaShingles />
      <TarjetaCurva />
      <TarjetaHiperplanos />
    </section>
  );
}

// Carcasa común de cada tarjeta: título, formulario, estado y resultado
function Tarjeta({ id, titulo, ayuda, cargando, error, children, formulario }) {
  return (
    <article className="tarjeta" aria-labelledby={id}>
      <h3 id={id}>{titulo}</h3>
      <p className="nota">{ayuda}</p>
      {formulario}
      {cargando && <Cargando texto="Calculando…" />}
      <ErrorCaja mensaje={error} />
      {children}
    </article>
  );
}

// ---------- B1: Jaccard entre dos conjuntos ----------
function TarjetaJaccard() {
  const [a, setA] = useState("a, b, c, d");
  const [b, setB] = useState("c, d, e, f");
  const { datos, error, cargando, ejecutar } = useAccion(api.calcJaccard);

  return (
    <Tarjeta
      id="calc-jaccard"
      titulo="Jaccard entre dos conjuntos"
      ayuda="Elementos separados por comas. Jaccard = elementos en común ÷ elementos en total."
      cargando={cargando}
      error={error}
      formulario={
        <div className="formulario">
          <label>
            Conjunto A
            <textarea rows="2" value={a} onChange={(e) => setA(e.target.value)} />
          </label>
          <label>
            Conjunto B
            <textarea rows="2" value={b} onChange={(e) => setB(e.target.value)} />
          </label>
          <button type="button" onClick={() => ejecutar(a, b)} disabled={cargando}>
            Calcular Jaccard
          </button>
        </div>
      }
    >
      {datos && (
        <div className="resultado">
          <p>En común: {datos.interseccion.join(", ") || "ninguno"}.</p>
          <p>En total: {datos.union.join(", ")}.</p>
          <p className="resumen">
            Jaccard = {datos.fraccion} = <strong>{fmt(datos.jaccard, 4)}</strong>
          </p>
        </div>
      )}
    </Tarjeta>
  );
}

// ---------- B2: shingles de palabras de dos textos ----------
function TarjetaShingles() {
  const [texto1, setTexto1] = useState("la nube permite alquilar recursos por demanda");
  const [texto2, setTexto2] = useState("la nube permite rentar recursos por demanda");
  const [k, setK] = useState(3);
  const { datos, error, cargando, ejecutar } = useAccion(api.calcShingles);
  const comunes = new Set(datos?.comunes ?? []);

  // Lista de shingles; los que están en los dos textos van resaltados con <mark>
  const lista = (shingles) => (
    <ul className="shingles">
      {shingles.map((s) => (
        <li key={s}>{comunes.has(s) ? <mark>{s}</mark> : s}</li>
      ))}
    </ul>
  );

  const normalizarK = (valor) => Math.min(10, Math.max(1, Number(valor) || 1));

  return (
    <Tarjeta
      id="calc-shingles"
      titulo="Shingles de palabras de dos textos"
      ayuda="Un k-shingle es un grupo de k palabras seguidas. Se ignoran mayúsculas, tildes y signos."
      cargando={cargando}
      error={error}
      formulario={
        <div className="formulario">
          <label>
            Texto 1
            <textarea rows="2" value={texto1} onChange={(e) => setTexto1(e.target.value)} />
          </label>
          <label>
            Texto 2
            <textarea rows="2" value={texto2} onChange={(e) => setTexto2(e.target.value)} />
          </label>
          <label>
            Palabras por shingle (k)
            <input
              type="number"
              min="1"
              max="10"
              value={k}
              onChange={(e) => setK(e.target.value === "" ? "" : Number(e.target.value))}
              onBlur={() => setK(normalizarK(k))}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              const kValido = normalizarK(k);
              setK(kValido);
              ejecutar(texto1, texto2, kValido);
            }}
            disabled={cargando}
          >
            Calcular shingles
          </button>
        </div>
      }
    >
      {datos && (
        <div className="resultado">
          <div className="dos-columnas">
            <div>
              <h4>Texto 1: {datos.n1} shingles</h4>
              {lista(datos.shingles1)}
            </div>
            <div>
              <h4>Texto 2: {datos.n2} shingles</h4>
              {lista(datos.shingles2)}
            </div>
          </div>
          <p className="nota">Resaltados: los shingles que están en los dos textos.</p>
          <p className="resumen">
            En común: {datos.comunes.length} de {datos.n_union} en total. Jaccard = <strong>{fmt(datos.jaccard, 4)}</strong>
          </p>
        </div>
      )}
    </Tarjeta>
  );
}

// ---------- B3: umbral y probabilidad de ser candidata ----------
function TarjetaCurva() {
  const [b, setB] = useState(20);
  const [r, setR] = useState(5);
  const [s, setS] = useState(0.8);
  const { datos, error, cargando, ejecutar } = useAccion(api.curvaS);

  const normalizarEntero = (valor, defecto = 1) => Math.max(1, Number(valor) || defecto);
  const normalizarS = (valor) => Math.min(1, Math.max(0, valor === "" ? 0 : Number(valor)));

  const bRes = Number(datos?.b ?? b);
  const rRes = Number(datos?.r ?? r);
  const sRes = Number(datos?.consulta?.s ?? s);
  const probUnaBanda = Math.pow(sRes, rRes);
  const probFalloUnaBanda = 1 - probUnaBanda;
  const probFalloTodas = Math.pow(probFalloUnaBanda, bRes);
  const probFinal = 1 - probFalloTodas;

  return (
    <Tarjeta
      id="calc-curva"
      titulo="Umbral y probabilidad de ser candidata"
      ayuda="Con b bandas de r filas, una pareja con Jaccard s es candidata con probabilidad 1 − (1 − s^r)^b. El umbral es aproximadamente (1/b)^(1/r)."
      cargando={cargando}
      error={error}
      formulario={
        <div className="formulario">
          <label>
            Bandas (b)
            <input
              type="number"
              min="1"
              value={b}
              onChange={(e) => setB(e.target.value === "" ? "" : Number(e.target.value))}
              onBlur={() => setB(normalizarEntero(b, 20))}
            />
          </label>
          <label>
            Filas por banda (r)
            <input
              type="number"
              min="1"
              value={r}
              onChange={(e) => setR(e.target.value === "" ? "" : Number(e.target.value))}
              onBlur={() => setR(normalizarEntero(r, 5))}
            />
          </label>
          <label>
            Jaccard de la pareja (s)
            <input
              type="number"
              min="0"
              max="1"
              step="0.05"
              value={s}
              onChange={(e) => setS(e.target.value === "" ? "" : Number(e.target.value))}
              onBlur={() => setS(normalizarS(s))}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              const bVal = normalizarEntero(b, 20);
              const rVal = normalizarEntero(r, 5);
              const sVal = normalizarS(s);
              setB(bVal);
              setR(rVal);
              setS(sVal);
              ejecutar(bVal, rVal, sVal);
            }}
            disabled={cargando}
          >
            Calcular
          </button>
        </div>
      }
    >
      {datos && (
        <div className="resultado">
          <p>
            Umbral <em>t</em> ≈{" "}
            <span>
              (<Fraccion num="1" den={datos.b} />)
              <sup>
                1/{datos.r}
              </sup>
            </span>{" "}
            = <strong>{fmt(datos.umbral_aprox, 3)}</strong>
          </p>
          {datos.consulta && (
            <>
              <p className="resumen">
                Con <em>s</em> = {fmt(datos.consulta.s, 2)}: probabilidad de ser candidata = <strong>{fmt(datos.consulta.p, 5)}</strong>
              </p>
              <div className="nota">
                <p>
                  <strong>Cálculo paso a paso:</strong>
                </p>
                <ol>
                  <li>
                    Umbral aproximado (punto de inflexión):{" "}
                    <span style={{ fontFamily: "Georgia, serif" }}>
                      <em>t</em> ≈ (<Fraccion num="1" den={<em>b</em>} />)
                      <sup>1/<em>r</em></sup> = (<Fraccion num="1" den={bRes} />)
                      <sup>1/{rRes}</sup> = ({fmt(1 / bRes, 4)})
                      <sup>{fmt(1 / rRes, 3)}</sup> ≈{" "}
                    </span>
                    <strong>{fmt(datos.umbral_aprox, 3)}</strong>
                  </li>
                  <li>
                    Probabilidad de coincidir en las {rRes} filas de 1 banda (regla AND):{" "}
                    <span style={{ fontFamily: "Georgia, serif" }}>
                      <em>s</em>
                      <sup>
                        <em>r</em>
                      </sup>{" "}
                      = ({fmt(sRes, 2)})<sup>{rRes}</sup> ={" "}
                    </span>
                    <strong>{fmt(probUnaBanda, 5)}</strong> ({fmt(probUnaBanda * 100, 2)}%)
                  </li>
                  <li>
                    Probabilidad de NO coincidir en 1 banda:{" "}
                    <span style={{ fontFamily: "Georgia, serif" }}>
                      1 − <em>s</em>
                      <sup>
                        <em>r</em>
                      </sup>{" "}
                      = 1 − {fmt(probUnaBanda, 5)} ={" "}
                    </span>
                    <strong>{fmt(probFalloUnaBanda, 5)}</strong>
                  </li>
                  <li>
                    Probabilidad de NO coincidir en ninguna de las {bRes} bandas:{" "}
                    <span style={{ fontFamily: "Georgia, serif" }}>
                      (1 − <em>s</em>
                      <sup>
                        <em>r</em>
                      </sup>
                      )
                      <sup>
                        <em>b</em>
                      </sup>{" "}
                      = ({fmt(probFalloUnaBanda, 5)})<sup>{bRes}</sup> ={" "}
                    </span>
                    <strong>{fmt(probFalloTodas, 6)}</strong>
                  </li>
                  <li>
                    Probabilidad de coincidir en al menos 1 banda (regla OR):{" "}
                    <span style={{ fontFamily: "Georgia, serif" }}>
                      <em>P</em> = 1 − (1 − <em>s</em>
                      <sup>
                        <em>r</em>
                      </sup>
                      )
                      <sup>
                        <em>b</em>
                      </sup>{" "}
                      = 1 − {fmt(probFalloTodas, 6)} ={" "}
                    </span>
                    <strong>{fmt(probFinal, 5)}</strong> ({fmt(probFinal * 100, 2)}%)
                  </li>
                </ol>
              </div>
            </>
          )}
          <CurvaS
            curvas={[{ etiqueta: `b=${datos.b}, r=${datos.r}`, puntos: datos.curva, umbral: datos.umbral_aprox }]}
            umbralObjetivo={datos.umbral_aprox}
            punto={datos.consulta}
            descripcion={`Curva en S para b=${datos.b} y r=${datos.r}`}
          />
        </div>
      )}
    </Tarjeta>
  );
}

// ---------- B4: hiperplanos aleatorios (similitud coseno) ----------
function TarjetaHiperplanos() {
  const [v1, setV1] = useState("1, 0");
  const [v2, setV2] = useState("1, 1");
  const { datos, error, cargando, ejecutar } = useAccion(api.calcHiperplanos);

  return (
    <Tarjeta
      id="calc-hiperplanos"
      titulo="Hiperplanos aleatorios: probabilidad de quedar del mismo lado"
      ayuda="Un hiperplano al azar deja dos vectores del mismo lado con probabilidad 1 − θ/180, donde θ es el ángulo entre ellos en grados."
      cargando={cargando}
      error={error}
      formulario={
        <div className="formulario">
          <label>
            Vector 1
            <input type="text" value={v1} onChange={(e) => setV1(e.target.value)} />
          </label>
          <label>
            Vector 2
            <input type="text" value={v2} onChange={(e) => setV2(e.target.value)} />
          </label>
          <button type="button" onClick={() => ejecutar(v1, v2)} disabled={cargando}>
            Calcular
          </button>
        </div>
      }
    >
      {datos && (
        <div className="resultado">
          <p>
            Ángulo θ = <strong>{fmt(datos.angulo_grados, 2)}°</strong> (coseno {fmt(datos.coseno, 4)})
          </p>
          <p className="resumen">
            <em>P</em> = 1 −{" "}
            <Fraccion num={`${fmt(datos.angulo_grados, 2)}°`} den="180°" /> ={" "}
            <strong>{fmt(datos.prob_mismo_lado, 4)}</strong>
          </p>
        </div>
      )}
    </Tarjeta>
  );
}