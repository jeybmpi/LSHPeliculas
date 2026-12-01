import { useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { fmt, fmtPct, fmtSegundos, observarCrecimiento, puntosCurva, recomendar, textoOrigenResultado, umbralAprox } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import { BarrasAceleracion, CurvaS } from "./Graficos.jsx";

const MAX_CONFIGURACIONES = 4;

export default function Comparacion() {
  const [umbral, setUmbral] = useState(0.4);
  const [configs, setConfigs] = useState([
    { b: 20, r: 5 },
    { b: 25, r: 4 },
    { b: 40, r: 3 },
  ]);
  const [tamanosTexto, setTamanosTexto] = useState(""); // vacío = la API elige (un cuarto, la mitad y todo)
  const [forzar, setForzar] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");
  const { datos, error, cargando, ejecutar } = useAccion(api.comparar);

  const cambiarConfig = (indice, campo, valor) =>
    setConfigs(configs.map((c, i) => (i === indice ? { ...c, [campo]: Number(valor) } : c)));

  function comparar() {
    // "100, 200 400" -> [100, 200, 400]
    const tamanos = tamanosTexto.split(/[,\s]+/).filter(Boolean).map(Number);
    if (tamanos.some((t) => !Number.isInteger(t))) {
      setErrorLocal("Los tamaños deben ser números enteros separados por comas, por ejemplo: 200, 400, 800.");
      return;
    }
    setErrorLocal("");
    ejecutar({
      configuraciones: configs.map((c) => [c.b, c.r]),
      umbral,
      tamanos: tamanos.length > 0 ? tamanos : null,
      forzar,
    });
  }

  return (
    <section aria-labelledby="titulo-comparar">
      <h2 id="titulo-comparar">Comparación con revisar todas las parejas</h2>
      <p className="intro">
        Revisar todas las parejas es exacto pero lento. LSH revisa solo las candidatas y verifica esas con el Jaccard real. Aquí se mide cuántas
        candidatas salen, cuántas parejas parecidas encuentra y cuánto tarda, con distintas configuraciones (b, r) y distintos tamaños.
      </p>

      <fieldset className="parametros">
        <legend>Qué comparar</legend>
        <label>
          Jaccard mínimo para ser «parecida»
          <input type="number" min="0.05" max="1" step="0.05" value={umbral} onChange={(e) => setUmbral(Number(e.target.value))} />
        </label>
        <label>
          Tamaños del banco (opcional)
          <input type="text" value={tamanosTexto} placeholder="Por defecto: un cuarto, la mitad y todo" onChange={(e) => setTamanosTexto(e.target.value)} />
        </label>
        <label className="casilla">
          <input type="checkbox" checked={forzar} onChange={(e) => setForzar(e.target.checked)} />
          Recalcular aunque ya haya un resultado guardado
        </label>
      </fieldset>

      <fieldset className="parametros">
        <legend>Configuraciones (b, r) a probar: hasta {MAX_CONFIGURACIONES}</legend>
        {configs.map((c, i) => (
          <div key={i} className="fila-config">
            <label>
              Bandas (b)
              <input type="number" min="1" value={c.b} onChange={(e) => cambiarConfig(i, "b", e.target.value)} />
            </label>
            <label>
              Filas por banda (r)
              <input type="number" min="1" value={c.r} onChange={(e) => cambiarConfig(i, "r", e.target.value)} />
            </label>
            <span className="nota">umbral ≈ {c.b > 0 && c.r > 0 ? fmt(umbralAprox(c.b, c.r), 2) : "—"}</span>
            <button type="button" onClick={() => setConfigs(configs.filter((_, j) => j !== i))} disabled={configs.length <= 1}>
              Quitar
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setConfigs([...configs, { b: 10, r: 10 }])} disabled={configs.length >= MAX_CONFIGURACIONES}>
          Agregar configuración
        </button>
      </fieldset>

      <button type="button" className="principal" onClick={comparar} disabled={cargando}>
        Comparar
      </button>
      <p className="nota">
        Si el resultado no estaba guardado, calcularlo puede tardar unos segundos. Después queda guardado y responde al instante.
      </p>

      {cargando && <Cargando texto="Comparando… esto puede tardar unos segundos." />}
      <ErrorCaja mensaje={errorLocal || error} />
      {datos && !cargando && <Resultado datos={datos} />}
    </section>
  );
}

// ---------- Resultado de una comparación ----------
function Resultado({ datos }) {
  const { resultados, umbral_objetivo: umbralObjetivo } = datos;
  const recomendacion = recomendar(resultados);
  const crecimiento = observarCrecimiento(resultados);
  const ultimo = resultados[resultados.length - 1];

  // Una curva en S por configuración (las del banco más grande; son las mismas en todos los tamaños)
  const curvas = ultimo.configuraciones.map((c) => ({
    etiqueta: `b=${c.b}, r=${c.r}`,
    puntos: puntosCurva(c.b, c.r),
    umbral: c.umbral_aprox,
  }));

  return (
    <div className="resultado">
      <p className="nota">{textoOrigenResultado(datos.origen_resultado, datos.almacen)}</p>
      {(datos.avisos ?? []).map((aviso) => (
        <p key={aviso} className="aviso">
          {aviso}
        </p>
      ))}

      {resultados.map((bloque) => (
        <TablaDeTamano key={bloque.n_peliculas} bloque={bloque} />
      ))}

      <h3>Tiempo frente a revisar todas las parejas</h3>
      <BarrasAceleracion resultados={resultados} />
      {crecimiento && <p>{crecimiento}</p>}

      <h3>Por qué cada configuración encuentra lo que encuentra</h3>
      <p>
        Una pareja con Jaccard s es candidata con probabilidad 1 − (1 − s^r)^b. Una configuración solo encuentra con seguridad las parejas que están
        por encima de su umbral: las que quedan por debajo se pierden casi siempre.
      </p>
      <CurvaS curvas={curvas} umbralObjetivo={umbralObjetivo} descripcion="Curvas en S de las configuraciones comparadas" />

      {recomendacion && (
        <div className="recomendacion">
          <h3>Configuración sugerida: (b={recomendacion.b}, r={recomendacion.r})</h3>
          <p>{recomendacion.texto}</p>
          <p className="nota">
            Es una sugerencia automática: prioriza encontrar al menos el 90 % de las parejas parecidas y, entre las que lo logran, la que revisa menos
            candidatas. Tu conclusión debe explicar el compromiso con tus propias palabras.
          </p>
        </div>
      )}

      <Glosario />
    </div>
  );
}

// Tabla de un tamaño de banco: fuerza bruta arriba y una fila por configuración
function TablaDeTamano({ bloque }) {
  const bruta = bloque.fuerza_bruta;
  return (
    <article className="bloque-tamano">
      <h3>
        {fmt(bloque.n_peliculas, 0)} películas ({fmt(bloque.total_parejas, 0)} parejas posibles)
      </h3>
      <p>
        Revisar todas las parejas: {fmt(bruta.comparaciones, 0)} comparaciones, {fmt(bruta.parecidas, 0)} parejas parecidas, {fmtSegundos(bruta.segundos)}.
      </p>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Configuración</th>
              <th scope="col">Umbral aprox.</th>
              <th scope="col">Candidatas</th>
              <th scope="col">% de las parejas</th>
              <th scope="col">Parecidas encontradas</th>
              <th scope="col">Recall</th>
              <th scope="col">Falsos positivos</th>
              <th scope="col">Falsos negativos</th>
              <th scope="col">Tiempo de LSH</th>
              <th scope="col">Veces más rápido</th>
            </tr>
          </thead>
          <tbody>
            {bloque.configuraciones.map((c) => (
              <tr key={`${c.b}-${c.r}`}>
                <th scope="row">
                  b={c.b}, r={c.r}
                </th>
                <td className="num">{fmt(c.umbral_aprox, 3)}</td>
                <td className="num">{fmt(c.candidatas, 0)}</td>
                <td className="num">{fmt(c.pct_de_todas_las_parejas, 2)} %</td>
                <td className="num">
                  {fmt(c.parecidas_encontradas, 0)} de {fmt(c.parecidas_reales, 0)}
                </td>
                <td className="num">{fmtPct(c.recall, 0)}</td>
                <td className="num">{fmt(c.falsos_positivos, 0)}</td>
                <td className="num">{fmt(c.falsos_negativos, 0)}</td>
                <td className="num">{fmtSegundos(c.seg_total)}</td>
                <td className="num">{c.aceleracion ? `${fmt(c.aceleracion, 1)}×` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

function Glosario() {
  return (
    <details className="glosario">
      <summary>Qué significa cada columna</summary>
      <dl>
        <dt>Candidatas</dt>
        <dd>Parejas que comparten al menos un cubo. Son las únicas que LSH verifica.</dd>
        <dt>Recall</dt>
        <dd>De las parejas realmente parecidas, qué parte encontró LSH.</dd>
        <dt>Falsos positivos</dt>
        <dd>Candidatas que no eran parecidas. Se descartan al verificarlas: cuestan tiempo, pero no dan resultados erróneos.</dd>
        <dt>Falsos negativos</dt>
        <dd>Parejas parecidas que LSH no propuso. Son la pérdida de ser aproximado.</dd>
        <dt>Tiempo de LSH</dt>
        <dd>Crear las firmas, armar los cubos y verificar las candidatas con el Jaccard real.</dd>
        <dt>Veces más rápido</dt>
        <dd>Tiempo de revisar todas las parejas dividido por el tiempo de LSH.</dd>
      </dl>
    </details>
  );
}
