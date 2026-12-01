import { useEffect, useState } from "react";
import { claveDePareja, fmt, nombreCorto } from "../logica.js";

// Muestra, una etapa a la vez (o todas juntas), cómo LSH llega a las parejas candidatas.
// `resultado` es la respuesta de POST /api/paso-a-paso.
export default function EtapasPasoAPaso({ resultado }) {
  const [actual, setActual] = useState(0);
  const [verTodo, setVerTodo] = useState(false);

  // Cuando llega un resultado nuevo, se vuelve a la primera etapa
  useEffect(() => {
    setActual(0);
  }, [resultado]);

  const { parametros } = resultado;
  const ids = resultado.peliculas.map((p) => p.id);
  const titulos = Object.fromEntries(resultado.peliculas.map((p) => [p.id, p.titulo]));
  const nombre = (id) => nombreCorto(titulos[id] ?? `#${id}`);
  const nombrePareja = ([x, y]) => `${nombre(x)} y ${nombre(y)}`;
  const esPropio = resultado.origen === "personalizado";
  const cosa = esPropio ? "elemento" : "película";

  const etapas = [
    {
      titulo: `Cada ${cosa} es un conjunto`,
      explicacion: esPropio
        ? "Cada elemento que escribiste es un conjunto: los valores separados por comas, o los shingles (grupos de k palabras seguidas) si escribiste textos."
        : "Para LSH, una película es el conjunto de usuarios a los que les gustó (calificación de 4 o 5). Dos películas parecidas comparten muchos usuarios.",
      cuerpo: <EtapaConjuntos peliculas={resultado.peliculas} />,
    },
    {
      titulo: "Similitud real (Jaccard)",
      explicacion:
        "Jaccard = elementos en común ÷ elementos en total (intersección ÷ unión). Esta es la respuesta exacta; LSH va a intentar encontrar las parejas parecidas sin calcularla para todas.",
      cuerpo: <EtapaJaccard datos={resultado.jaccard_real} nombre={nombre} />,
    },
    {
      titulo: "De dónde sale un valor de la firma",
      explicacion:
        "Una función hash convierte cada elemento en un número. El mínimo de todos esos números es un valor de la firma. Esto es lo que se hace, en pequeño, con una sola función hash y una sola película:",
      cuerpo: <EtapaHash ejemplo={resultado.ejemplo_hash} nombre={nombre} cosa={cosa} />,
    },
    {
      titulo: "Firmas completas",
      explicacion:
        `Se repite con ${parametros.n_hashes} funciones hash distintas: cada ${cosa} queda resumido en ${parametros.n_hashes} números (su firma). ` +
        `Las líneas gruesas separan las ${parametros.b} bandas de ${parametros.r} filas.`,
      cuerpo: <EtapaFirmas firmas={resultado.firmas} ids={ids} r={parametros.r} nombre={nombre} />,
    },
    {
      titulo: "Estimar la similitud con las firmas",
      explicacion:
        "Dos conjuntos parecidos tienen firmas que coinciden en muchas filas. La fracción de filas iguales estima su Jaccard. Con pocas funciones hash la estimación es burda; con más, se acerca al valor real.",
      cuerpo: <EtapaEstimaciones estimaciones={resultado.estimaciones} n={parametros.n_hashes} nombrePareja={nombrePareja} />,
    },
    {
      titulo: "Bandas y cubos",
      explicacion:
        `La firma se parte en ${parametros.b} bandas de ${parametros.r} filas. En cada banda, los elementos con exactamente los mismos ${parametros.r} valores caen en el mismo cubo. ` +
        "Que dos elementos caigan juntos en algún cubo es la señal de que pueden ser parecidos.",
      cuerpo: <EtapaBandas bandas={resultado.bandas} ids={ids} nombre={nombre} />,
    },
    {
      titulo: "Parejas candidatas",
      explicacion:
        "Una pareja es candidata si coincide en al menos una banda. Solo las candidatas se verifican con el Jaccard real: el resto no se compara nunca, y ahí está el ahorro.",
      cuerpo: (
        <EtapaCandidatas
          candidatas={resultado.candidatas}
          estimaciones={resultado.estimaciones}
          total={resultado.parejas_totales}
          umbral={parametros.umbral_aprox}
          nombrePareja={nombrePareja}
        />
      ),
    },
  ];

  return (
    <div className="etapas">
      <p className="nota">
        Configuración: b={parametros.b} bandas, r={parametros.r} filas por banda ({parametros.n_hashes} funciones hash). Umbral aproximado: (1/b)^(1/r) ≈{" "}
        {fmt(parametros.umbral_aprox, 3)}.
      </p>

      <div className="navegacion-etapas">
        <button type="button" onClick={() => setActual(actual - 1)} disabled={verTodo || actual === 0}>
          Anterior
        </button>
        <span aria-live="polite">{verTodo ? "Todas las etapas" : `Etapa ${actual + 1} de ${etapas.length}`}</span>
        <button type="button" onClick={() => setActual(actual + 1)} disabled={verTodo || actual === etapas.length - 1}>
          Siguiente
        </button>
        <label className="casilla">
          <input type="checkbox" checked={verTodo} onChange={(e) => setVerTodo(e.target.checked)} />
          Ver todas las etapas
        </label>
      </div>

      {etapas.map(
        (etapa, i) =>
          (verTodo || i === actual) && (
            <article key={etapa.titulo} className="etapa">
              <h3>
                {i + 1}. {etapa.titulo}
              </h3>
              <p>{etapa.explicacion}</p>
              {etapa.cuerpo}
            </article>
          )
      )}
    </div>
  );
}

// ---------- Etapa 1 ----------
function EtapaConjuntos({ peliculas }) {
  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Elementos del conjunto</th>
            <th>Primeros elementos</th>
          </tr>
        </thead>
        <tbody>
          {peliculas.map((p) => (
            <tr key={p.id}>
              <th scope="row">{p.titulo}</th>
              <td className="num">{fmt(p.n_usuarios, 0)}</td>
              <td>{p.muestra_usuarios.join(", ")}{p.n_usuarios > p.muestra_usuarios.length ? "…" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Etapa 2 ----------
// Cada celda se tiñe más cuanto mayor es el Jaccard (el número siempre está escrito)
function EtapaJaccard({ datos, nombre }) {
  return (
    <div className="tabla-scroll">
      <table className="matriz">
        <thead>
          <tr>
            <th />
            {datos.ids.map((id) => (
              <th key={id} scope="col">
                {nombre(id)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {datos.ids.map((id, fila) => (
            <tr key={id}>
              <th scope="row">{nombre(id)}</th>
              {datos.matriz[fila].map((valor, columna) => (
                <td
                  key={datos.ids[columna]}
                  className="num"
                  style={{ background: `color-mix(in srgb, var(--color-acento) ${Math.round(valor * 55)}%, transparent)` }}
                >
                  {fmt(valor, 2)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Etapa 3 ----------
function EtapaHash({ ejemplo, nombre, cosa }) {
  return (
    <div>
      <p>
        Fórmula: <code>{ejemplo.formula}</code>, con a = {ejemplo.a} y b = {ejemplo.b}. Se aplica a cada elemento de «{nombre(ejemplo.pelicula_id)}»:
      </p>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Elemento x</th>
              <th>h(x)</th>
            </tr>
          </thead>
          <tbody>
            {ejemplo.primeros_valores.map((v) => (
              <tr key={v.usuario}>
                <td>{v.usuario}</td>
                <td className="num">{v.h}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nota">(Solo se muestran los primeros valores.)</p>
      <p>
        El menor valor entre <em>todos</em> los elementos es <strong className="num">{ejemplo.valor_minimo}</strong>, y lo dio el elemento{" "}
        {ejemplo.usuario_del_minimo}. Ese número es la primera posición de la firma de este {cosa}.
      </p>
    </div>
  );
}

// ---------- Etapa 4 ----------
function EtapaFirmas({ firmas, ids, r, nombre }) {
  const n = firmas[ids[0]].length;
  return (
    <div className="tabla-scroll">
      <table className="firmas">
        <thead>
          <tr>
            <th scope="col">Función</th>
            {ids.map((id) => (
              <th key={id} scope="col">
                {nombre(id)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: n }, (_, k) => (
            <tr key={k} className={k % r === 0 ? "inicio-banda" : undefined}>
              <th scope="row">h{k + 1}</th>
              {ids.map((id) => (
                <td key={id} className="num">
                  {firmas[id][k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Etapa 5 ----------
function EtapaEstimaciones({ estimaciones, n, nombrePareja }) {
  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Pareja</th>
            <th scope="col">Jaccard real</th>
            <th scope="col">Filas iguales</th>
            <th scope="col">Jaccard estimado</th>
          </tr>
        </thead>
        <tbody>
          {estimaciones.map((e) => (
            <tr key={claveDePareja(e.par[0], e.par[1])}>
              <th scope="row">{nombrePareja(e.par)}</th>
              <td className="num">{fmt(e.jaccard_real, 3)}</td>
              <td>{e.posiciones_iguales.length ? e.posiciones_iguales.map((k) => `h${k + 1}`).join(", ") : "ninguna"}</td>
              <td className="num">
                {e.posiciones_iguales.length}/{n} = {fmt(e.jaccard_estimado, 3)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Etapa 6 ----------
function EtapaBandas({ bandas, ids, nombre }) {
  return (
    <div>
      {bandas.map((banda) => (
        <div key={banda.banda} className="banda">
          <h4>
            Banda {banda.banda + 1} (filas h{banda.filas[0] + 1} a h{banda.filas[1] + 1})
          </h4>
          <div className="tabla-scroll">
            <table>
              <tbody>
                {ids.map((id) => (
                  <tr key={id} className={banda.colisiones.some((c) => c.includes(id)) ? "colision" : undefined}>
                    <th scope="row">{nombre(id)}</th>
                    <td className="num">{banda.valores_por_pelicula[id].join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {banda.colisiones.length === 0
              ? "Ningún cubo tiene más de un elemento."
              : `Caen en el mismo cubo: ${banda.colisiones.map((c) => c.map(nombre).join(", ")).join(" | ")}.`}
          </p>
        </div>
      ))}
    </div>
  );
}

// ---------- Etapa 7 ----------
function EtapaCandidatas({ candidatas, estimaciones, total, umbral, nombrePareja }) {
  const esCandidata = new Set(candidatas.map((c) => claveDePareja(c.par[0], c.par[1])));
  // Parejas que LSH no propuso aunque su Jaccard real supera el umbral aproximado: posibles pérdidas
  const perdidas = estimaciones.filter((e) => !esCandidata.has(claveDePareja(e.par[0], e.par[1])) && e.jaccard_real >= umbral);

  return (
    <div>
      <p className="resumen">
        <strong>{candidatas.length}</strong> candidatas de {total} parejas posibles.
      </p>
      {candidatas.length > 0 && (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Pareja candidata</th>
                <th scope="col">Bandas en común</th>
                <th scope="col">Jaccard real</th>
              </tr>
            </thead>
            <tbody>
              {candidatas.map((c) => (
                <tr key={claveDePareja(c.par[0], c.par[1])}>
                  <th scope="row">{nombrePareja(c.par)}</th>
                  <td>{c.bandas_en_comun.map((k) => k + 1).join(", ")}</td>
                  <td className="num">{fmt(c.jaccard_real, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {perdidas.length > 0 ? (
        <p className="aviso">
          LSH no propuso {perdidas.length === 1 ? "esta pareja" : "estas parejas"}, aunque su Jaccard real es mayor que {fmt(umbral, 2)}:{" "}
          {perdidas.map((e) => nombrePareja(e.par)).join("; ")}. Son falsos negativos: LSH es aproximado y a veces pierde alguna.
        </p>
      ) : (
        <p className="nota">LSH no perdió ninguna pareja con Jaccard real mayor que {fmt(umbral, 2)}.</p>
      )}
      <p className="nota">Una candidata con Jaccard real bajo es un falso positivo: al verificarla se descarta.</p>
    </div>
  );
}
