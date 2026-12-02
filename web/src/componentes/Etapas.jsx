import { useEffect, useState } from "react";
import { fmt } from "../logica.js";

const NOMBRES_PASOS = [
  "1. Conjuntos de partida",
  "2. Firmas MinHash",
  "3. Bandas",
  "4. Cubos (buckets)",
  "5. Recomendaciones y Jaccard",
];

export default function EtapasPasoAPaso({ resultado, peliculaObjetivo, umbral = 0.3 }) {
  const [paso, setPaso] = useState(0);

  // Estados para la animación del Paso 2 (Firmas MinHash)
  const [filasVisibles, setFilasVisibles] = useState(0);
  const [animando, setAnimando] = useState(false);

  const {
    peliculas = [],
    bandas = [],
    cubos_con_colision = [],
    candidatas = [],
    b,
    r,
    n_funciones = 0,
  } = resultado || {};

  // Al cargar un resultado nuevo, vuelve al Paso 1 y prepara la animación
  useEffect(() => {
    setPaso(0);
    setFilasVisibles(Math.min(1, n_funciones));
    setAnimando(false);
  }, [resultado, n_funciones]);

  // Al entrar al Paso 2, arranca automáticamente la animación si aún no terminó
  useEffect(() => {
    if (paso === 1 && n_funciones > 0) {
      setFilasVisibles(1);
      setAnimando(true);
    } else {
      setAnimando(false);
    }
  }, [paso, n_funciones]);

  // Temporizador de la animación fila por fila en el Paso 2
  useEffect(() => {
    if (!animando) return;
    if (filasVisibles >= n_funciones) {
      setAnimando(false);
      return;
    }

    const velocidadMs = n_funciones > 30 ? 80 : 250;
    const timer = setTimeout(() => {
      setFilasVisibles((prev) => Math.min(n_funciones, prev + 1));
    }, velocidadMs);

    return () => clearTimeout(timer);
  }, [animando, filasVisibles, n_funciones]);

  const esPersonalizado = peliculas.some((p) => p.id < 0);
  const etiquetaElemento = esPersonalizado ? "Elemento" : "Película";
  const etiquetaConjunto = esPersonalizado ? "Elementos del conjunto" : "Usuarios que la valoraron bien";

  // En el Paso 1, si hay una película buscada desde "Buscar parecidas", mostramos solo esa película
  const peliculasPaso1 =
    peliculaObjetivo && !esPersonalizado
      ? peliculas.filter((p) => p.id === peliculaObjetivo.id || p.titulo === peliculaObjetivo.titulo)
      : peliculas;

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

  const totalPasos = NOMBRES_PASOS.length;

  return (
    <div className="etapas">
      {/* Navegación superior entre los 5 pasos */}
      <div
        className="navegacion-pasos"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem",
          alignItems: "center",
          justifyContent: "space-between",
          margin: "1.25rem 0",
          padding: "0.75rem",
          borderRadius: "8px",
          background: "rgba(255, 255, 255, 0.04)",
          border: "1px solid rgba(128, 128, 128, 0.25)",
        }}
      >
        <button type="button" onClick={() => setPaso((p) => Math.max(0, p - 1))} disabled={paso === 0}>
          ← Anterior
        </button>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", justifyContent: "center" }}>
          {NOMBRES_PASOS.map((titulo, idx) => (
            <button
              key={titulo}
              type="button"
              onClick={() => setPaso(idx)}
              aria-current={paso === idx ? "step" : undefined}
              style={{
                fontWeight: paso === idx ? "bold" : "normal",
                opacity: paso === idx ? 1 : 0.75,
                textDecoration: paso === idx ? "underline" : "none",
              }}
            >
              Paso {idx + 1}
            </button>
          ))}
        </div>

        <button type="button" onClick={() => setPaso((p) => Math.min(totalPasos - 1, p + 1))} disabled={paso === totalPasos - 1}>
          Siguiente →
        </button>
      </div>

      <p className="nota" style={{ marginBottom: "1rem" }}>
        <strong>
          Paso {paso + 1} de {totalPasos}:
        </strong>{" "}
        {NOMBRES_PASOS[paso]}
      </p>

      {/* PASO 1: Solo la película buscada (o todos los elementos en caso propio) */}
      {paso === 0 && (
        <section className="etapa">
          <h3>1. Conjuntos de partida</h3>
          <p>
            {esPersonalizado
              ? "Cada elemento se representa como un conjunto. La similitud de Jaccard compara cuántos elementos comparten sobre el total."
              : peliculaObjetivo
              ? `Representamos «${peliculaObjetivo.titulo}» como el conjunto de usuarios que le dieron una valoración alta (≥ 4 estrellas). En los siguientes pasos LSH comparará esta firma con las candidatas del catálogo.`
              : "Cada película se representa como el conjunto de usuarios que le dieron una valoración alta (≥ 4 estrellas)."}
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
                {peliculasPaso1.map((p) => (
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
      )}

      {/* PASO 2: Firmas MinHash con animación fila por fila */}
      {paso === 1 && (
        <section className="etapa">
          <h3>2. Firmas minhash ({n_funciones} filas)</h3>
          <p>
            Cada fila aplica una función hash distinta al conjunto y se queda con el valor mínimo. Si dos películas comparten muchos usuarios, su
            mínimo coincide con frecuencia (resaltado).
          </p>

          {/* Controles de reproducción de la animación */}
          <div
            className="controles-animacion"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.5rem",
              alignItems: "center",
              margin: "0.75rem 0 1rem 0",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (filasVisibles >= n_funciones) setFilasVisibles(1);
                setAnimando(!animando);
              }}
            >
              {animando ? "⏸ Pausar" : filasVisibles >= n_funciones ? "↻ Repetir animación" : "▶ Reproducir"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAnimando(false);
                setFilasVisibles((prev) => Math.min(n_funciones, prev + 1));
              }}
              disabled={filasVisibles >= n_funciones}
            >
              +1 fila
            </button>
            <button
              type="button"
              onClick={() => {
                setAnimando(false);
                setFilasVisibles(n_funciones);
              }}
              disabled={filasVisibles >= n_funciones}
            >
              Mostrar todas ({n_funciones})
            </button>
            <span className="nota" style={{ marginLeft: "0.5rem" }}>
              Calculando fila <strong>{filasVisibles}</strong> de <strong>{n_funciones}</strong>
            </span>
          </div>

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
                {Array.from({ length: filasVisibles }, (_, i) => {
                  const valorObjetivo = peliculas[0]?.firma?.[i];
                  const esFilaActual = i === filasVisibles - 1 && animando;

                  return (
                    <tr
                      key={i}
                      style={{
                        backgroundColor: esFilaActual ? "rgba(99, 102, 241, 0.18)" : undefined,
                        transition: "background-color 0.2s ease",
                      }}
                    >
                      <td>
                        <strong>h{i + 1}</strong>
                      </td>
                      {peliculas.map((p, colIdx) => {
                        const val = p.firma?.[i];
                        const coincideConObjetivo = colIdx > 0 && val !== undefined && val === valorObjetivo;
                        return (
                          <td
                            key={p.id}
                            style={{
                              fontWeight: coincideConObjetivo ? "bold" : "normal",
                              backgroundColor: coincideConObjetivo ? "rgba(34, 197, 94, 0.16)" : undefined,
                            }}
                            title={coincideConObjetivo ? `Coincide con ${peliculas[0]?.titulo}` : undefined}
                          >
                            {val ?? "—"}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PASO 3 */}
      {paso === 2 && (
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
      )}

      {/* PASO 4 */}
      {paso === 3 && (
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
      )}

      {/* PASO 5 */}
      {paso === 4 && (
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
      )}

      {/* Botones inferiores */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: "1.5rem",
        }}
      >
        <button type="button" onClick={() => setPaso((p) => Math.max(0, p - 1))} disabled={paso === 0}>
          ← Anterior
        </button>
        <button type="button" onClick={() => setPaso((p) => Math.min(totalPasos - 1, p + 1))} disabled={paso === totalPasos - 1}>
          Siguiente →
        </button>
      </div>
    </div>
  );
}