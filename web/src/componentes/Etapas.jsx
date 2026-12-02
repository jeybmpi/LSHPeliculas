import { fmt } from "../logica.js";

export default function EtapasPasoAPaso({ resultado, peliculaObjetivo, umbral = 0.3 }) {
  const {
    peliculas = [],
    bandas = [],
    cubos_con_colision = [],
    candidatas = [],
    b,
    r,
    n_funciones,
  } = resultado || {};

  const esPersonalizado = peliculas.some((p) => p.id < 0);
  const etiquetaElemento = esPersonalizado ? "Elemento" : "Película";
  const etiquetaConjunto = esPersonalizado ? "Elementos del conjunto" : "Usuarios que la valoraron bien";

  // Extrae los nombres de la pareja sin importar si el backend los llama (a, b) o (pelicula_a, pelicula_b)
  const obtenerPar = (c) => ({
    tituloA: c.a ?? c.pelicula_a ?? c.titulo_a ?? "",
    tituloB: c.b ?? c.pelicula_b ?? c.titulo_b ?? "",
    bandasComun: c.bandas_en_comun ?? c.bandas ?? [],
    jaccardEst: c.jaccard_estimado ?? c.estimado ?? null,
    jaccardReal: c.jaccard_real ?? c.jaccard ?? 0,
  });

  const candidatasNormalizadas = candidatas.map(obtenerPar);

  const candidatasFiltradas = peliculaObjetivo
    ? candidatasNormalizadas
        .filter((c) => c.tituloA === peliculaObjetivo.titulo || c.tituloB === peliculaObjetivo.titulo)
        .sort((x, y) => y.jaccardReal - x.jaccardReal)
    : candidatasNormalizadas;

  return (
    <div className="etapas">
      <section className="etapa">
        <h3>1. Conjuntos de partida</h3>
        <p>
          {esPersonalizado
            ? "Cada elemento se representa como un conjunto. La similitud de Jaccard compara cuántos elementos comparten sobre el total."
            : "Cada película se representa como el conjunto de usuarios que le dieron una valoración alta (≥ 4 estrellas). Dos películas se parecen si comparten muchos de esos usuarios."}
        </p>
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>{etiquetaElemento}</th>
                <th>Tamaño del conjunto</th>
                <th>{etiquetaConjunto} (muestra)</th>
              </tr>
            </thead>
            <tbody>
              {peliculas.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.titulo}</strong>
                  </td>
                  <td>{p.n_usuarios}</td>
                  <td className="muestra">
                    {(p.muestra_usuarios || []).join(", ")}
                    {p.n_usuarios > (p.muestra_usuarios || []).length ? ", …" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="etapa">
        <h3>2. Firmas minhash ({n_funciones} filas)</h3>
        <p>
          Cada fila aplica una función hash distinta al conjunto y se queda con el valor mínimo. Si dos elementos tienen muchos elementos en común,
          es muy probable que su mínimo coincida en cada fila.
        </p>
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Fila (hash)</th>
                {peliculas.map((p) => (
                  <th key={p.id}>{p.titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: n_funciones || 0 }, (_, i) => (
                <tr key={i}>
                  <td>h{i + 1}</td>
                  {peliculas.map((p) => (
                    <td key={p.id}>{p.firma?.[i] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="etapa">
        <h3>
          3. División en {b} bandas de {r} filas
        </h3>
        <p>
          La firma se corta en {b} trozos seguidos. Para que dos películas caigan en el mismo cubo en una banda, tienen que coincidir en las {r}{" "}
          filas de esa banda a la vez (regla AND).
        </p>
        <div className="bandas">
          {bandas.map((banda) => (
            <div key={banda.banda} className="banda">
              <h4>
                Banda {banda.banda} (filas {banda.filas?.[0]} a {banda.filas?.[banda.filas.length - 1]})
              </h4>
              <ul>
                {(banda.trozos || []).map((t) => (
                  <li key={t.pelicula_id}>
                    <strong>{t.titulo}:</strong> <code>({(t.valores || []).join(", ")})</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="etapa">
        <h3>4. Cubos (buckets) donde coincidieron</h3>
        <p>
          Cada combinación de {r} números dentro de una banda va a un cubo. Solo interesan los cubos donde cayeron dos o más elementos (regla OR
          entre bandas).
        </p>
        {cubos_con_colision.length === 0 ? (
          <p className="vacio">Ningún par coincidió en ninguna banda. Prueba con más bandas (b) o menos filas por banda (r).</p>
        ) : (
          <ul className="cubos">
            {cubos_con_colision.map((c, i) => (
              <li key={i}>
                <strong>Banda {c.banda}</strong>, cubo <code>({(c.clave || []).join(", ")})</code>: {(c.peliculas || []).join(" · ")}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="etapa">
        <h3>
          {peliculaObjetivo
            ? `5. Recomendaciones encontradas para «${peliculaObjetivo.titulo}»`
            : "5. Parejas candidatas y similitud real"}
        </h3>
        <p>
          {peliculaObjetivo
            ? `De los cubos donde cayó «${peliculaObjetivo.titulo}», LSH propone estas películas como candidatas y verifica su Jaccard real frente al umbral (${fmt(umbral, 2)}):`
            : "Las parejas que comparten al menos un cubo pasan a verificarse con el Jaccard real sobre los conjuntos completos. Así LSH evita comparar todas contra todas."}
        </p>
        {candidatasFiltradas.length === 0 ? (
          <p className="vacio">
            No hubo coincidencias en cubos para {peliculaObjetivo ? `«${peliculaObjetivo.titulo}»` : "ninguna pareja"}.
          </p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>{peliculaObjetivo ? "Película recomendada" : "Pareja candidata"}</th>
                  <th>Bandas en común</th>
                  <th>Jaccard estimado</th>
                  <th>Jaccard real</th>
                  {peliculaObjetivo && <th>¿Se recomienda?</th>}
                </tr>
              </thead>
              <tbody>
                {candidatasFiltradas.map((c, i) => {
                  const recomendada =
                    c.tituloA === peliculaObjetivo?.titulo
                      ? c.tituloB
                      : c.tituloB === peliculaObjetivo?.titulo
                      ? c.tituloA
                      : `${c.tituloA} y ${c.tituloB}`;
                  const pasaUmbral = c.jaccardReal >= umbral;

                  return (
                    <tr key={i}>
                      <td>
                        <strong>{recomendada}</strong>
                      </td>
                      <td>{Array.isArray(c.bandasComun) ? c.bandasComun.join(", ") : c.bandasComun}</td>
                      <td>{c.jaccardEst !== null ? fmt(c.jaccardEst, 3) : "—"}</td>
                      <td>
                        <strong>{fmt(c.jaccardReal, 3)}</strong>
                      </td>
                      {peliculaObjetivo && (
                        <td>{pasaUmbral ? `Sí (≥ ${fmt(umbral, 2)})` : `No (< ${fmt(umbral, 2)})`}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}