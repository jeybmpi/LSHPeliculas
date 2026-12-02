import { useEffect, useState } from "react";
import { fmt } from "../logica.js";

const NOMBRES_PASOS = [
  { titulo: "Conjuntos de partida", sub: "Usuarios / Shingles" },
  { titulo: "Firmas MinHash", sub: "Hashing y tiras de firma" },
  { titulo: "Bandas", sub: "b bandas de r filas (AND)" },
  { titulo: "Cubos (Buckets)", sub: "Colisiones y embudo (OR)" },
  { titulo: "Recomendaciones", sub: "Jaccard real vs. estimado" },
];

const VELOCIDADES = [
  { label: "Lenta", x: 0.5 },
  { label: "Normal", x: 1 },
  { label: "Rápida", x: 2 },
];

/** Genera un color HSL consistente a partir del valor numérico del hash */
const colorHash = (val) => {
  const n = Math.abs(Number(val) || 0);
  const hue = (n * 137.508) % 360;
  return `hsl(${Math.round(hue)} 68% 52%)`;
};

/** Línea de tiempo interactiva con Play, Pausa, Paso a paso, Deslizador y Velocidad */
function useTimeline(total, baseMs) {
  const last = Math.max(total - 1, 0);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    setT(0);
    setPlaying(false);
  }, [total]);

  const cur = Math.min(t, last);

  useEffect(() => {
    if (!playing) return;
    if (cur >= last) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => {
      setT(cur + 1);
      if (cur + 1 >= last) setPlaying(false);
    }, baseMs / speed);
    return () => clearTimeout(id);
  }, [playing, cur, last, baseMs, speed]);

  const atEnd = cur >= last;

  return {
    t: cur,
    last,
    total,
    playing,
    speed,
    atEnd,
    setSpeed,
    toggle: () => {
      if (playing) setPlaying(false);
      else {
        if (atEnd) setT(0);
        setPlaying(last > 0);
      }
    },
    prev: () => {
      setPlaying(false);
      setT((v) => Math.max(Math.min(v, last) - 1, 0));
    },
    next: () => {
      setPlaying(false);
      setT((v) => Math.min(Math.min(v, last) + 1, last));
    },
    seek: (v) => {
      setPlaying(false);
      setT(Math.min(Math.max(v, 0), last));
    },
    resetAndPlay: () => {
      setT(0);
      setPlaying(last > 0);
    },
  };
}

function ControlesAnimacion({ tl, etiqueta = "Fila" }) {
  return (
    <div
      role="group"
      aria-label="Control de la animación"
      style={{
        display: "flex",
        gap: "8px",
        flexWrap: "wrap",
        alignItems: "center",
        margin: "12px 0 16px",
        padding: "10px 12px",
        border: "1px solid rgba(128,128,128,0.28)",
        borderRadius: "12px",
        background: "rgba(128,128,128,0.06)",
      }}
    >
      <button type="button" onClick={tl.prev} disabled={tl.t === 0}>
        ← Atrás
      </button>
      <button type="button" className="principal" onClick={tl.toggle} disabled={tl.last === 0}>
        {tl.playing ? "❚❚ Pausar" : tl.atEnd ? "↻ Repetir" : "▶ Reproducir"}
      </button>
      <button type="button" onClick={tl.next} disabled={tl.atEnd}>
        Adelante →
      </button>
      <input
        type="range"
        min={0}
        max={tl.last}
        step={1}
        value={tl.t}
        onChange={(e) => tl.seek(Number(e.target.value))}
        style={{ flex: 1, minWidth: "130px", accentColor: "#4159d2" }}
        aria-label="Progreso de la animación"
      />
      <span style={{ fontFamily: "monospace", fontSize: "0.9rem", minWidth: "85px", textAlign: "right" }}>
        {etiqueta} {tl.t + 1} / {tl.total}
      </span>
      <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.85rem" }}>
        Velocidad
        <select value={tl.speed} onChange={(e) => tl.setSpeed(Number(e.target.value))}>
          {VELOCIDADES.map((o) => (
            <option key={o.x} value={o.x}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export default function EtapasPasoAPaso({ resultado, peliculaObjetivo, umbral = 0.3 }) {
  const [paso, setPaso] = useState(0);
  const [reproducirPaso, setReproducirPaso] = useState(false);

  const {
    peliculas = [],
    bandas = [],
    cubos_con_colision = [],
    candidatas = [],
    b = 0,
    r = 0,
    n_funciones = 0,
  } = resultado || {};

  // Al cambiar de búsqueda, vuelve al Paso 1
  useEffect(() => {
    setPaso(0);
    setReproducirPaso(false);
  }, [resultado]);

  // Reproducción automática entre los 5 pasos si el usuario pulsa "▶ Recorrido automático"
  useEffect(() => {
    if (!reproducirPaso) return;
    if (paso >= NOMBRES_PASOS.length - 1) {
      setReproducirPaso(false);
      return;
    }
    const id = setTimeout(() => setPaso((p) => p + 1), 6000);
    return () => clearTimeout(id);
  }, [reproducirPaso, paso]);

  const esPersonalizado = peliculas.some((p) => p.id < 0);
  const etiquetaElemento = esPersonalizado ? "Elemento" : "Película";
  const etiquetaConjunto = esPersonalizado ? "Shingles / Elementos" : "Usuarios que la valoraron bien";

  // Película principal (buscada) y candidatas a comparar
  const peliculaBase =
    (peliculaObjetivo && !esPersonalizado
      ? peliculas.find((p) => p.id === peliculaObjetivo.id || p.titulo === peliculaObjetivo.titulo)
      : peliculas[0]) || peliculas[0];

  const peliculasComparadas = peliculas.filter((p) => p.id !== peliculaBase?.id);

  // En el Paso 1 mostramos solo la película buscada (si viene de búsqueda) o todos en caso propio
  const peliculasPaso1 = peliculaObjetivo && !esPersonalizado && peliculaBase ? [peliculaBase] : peliculas;

  // Línea de tiempo para animar las filas de MinHash en el Paso 2
  const tlMinHash = useTimeline(Math.max(n_funciones, 1), n_funciones > 30 ? 140 : 350);

  // Arranca automáticamente la animación de MinHash al entrar al Paso 2
  useEffect(() => {
    if (paso === 1 && n_funciones > 1) {
      tlMinHash.resetAndPlay();
    }
  }, [paso, n_funciones]);

  const obtenerPar = (c) => ({
    tituloA: c.a ?? c.pelicula_a ?? c.titulo_a ?? "",
    tituloB: c.b ?? c.pelicula_b ?? c.titulo_b ?? "",
    bandasComun: c.bandas_en_comun ?? c.bandas ?? [],
    jaccardEst: c.jaccard_estimado ?? c.estimado ?? null,
    jaccardReal: c.jaccard_real ?? c.jaccard ?? 0,
  });

  const candidatasNormalizadas = candidatas.map(obtenerPar);

  const candidatasFiltradas = peliculaBase
    ? candidatasNormalizadas
        .filter((c) => c.tituloA === peliculaBase.titulo || c.tituloB === peliculaBase.titulo)
        .sort((x, y) => y.jaccardReal - x.jaccardReal)
    : candidatasNormalizadas;

  const totalPasos = NOMBRES_PASOS.length;
  const filaActualIdx = tlMinHash.t;
  const filasReveladas = filaActualIdx + 1;

  return (
    <div className="etapas" style={{ marginTop: "1.25rem" }}>
      {/* Barra superior estilo Stepper */}
      <nav
        aria-label="Pasos del algoritmo LSH"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
          gap: "8px",
          marginBottom: "1rem",
        }}
      >
        {NOMBRES_PASOS.map((s, j) => {
          const activo = j === paso;
          const completado = j < paso;
          return (
            <button
              key={s.titulo}
              type="button"
              onClick={() => {
                setPaso(j);
                setReproducirPaso(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                textAlign: "left",
                padding: "10px 12px",
                borderRadius: "12px",
                border: activo ? "2px solid #4159d2" : "1px solid rgba(128,128,128,0.3)",
                background: activo ? "rgba(65, 89, 210, 0.12)" : "transparent",
                fontWeight: activo ? "bold" : "normal",
              }}
            >
              <span
                style={{
                  display: "inline-grid",
                  placeItems: "center",
                  width: "26px",
                  height: "26px",
                  borderRadius: "50%",
                  flexShrink: 0,
                  fontSize: "0.85rem",
                  fontWeight: "bold",
                  background: activo ? "#4159d2" : completado ? "#1a9e72" : "rgba(128,128,128,0.25)",
                  color: activo || completado ? "#fff" : "inherit",
                }}
              >
                {j + 1}
              </span>
              <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                <span style={{ fontSize: "0.92rem" }}>{s.titulo}</span>
                <small style={{ opacity: 0.72, fontSize: "0.75rem", fontWeight: "normal" }}>{s.sub}</small>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Cabecera del paso actual con controles Anterior / Siguiente */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
          padding: "10px 14px",
          borderRadius: "12px",
          border: "1px solid rgba(128,128,128,0.25)",
          marginBottom: "1rem",
        }}
      >
        <div>
          <strong style={{ fontSize: "1.05rem" }}>
            Paso {paso + 1} de {totalPasos}: {NOMBRES_PASOS[paso].titulo}
          </strong>
          <div style={{ fontSize: "0.85rem", opacity: 0.75 }}>{NOMBRES_PASOS[paso].sub}</div>
        </div>
        <div style={{ display: "flex", gap: "6px" }}>
          <button type="button" onClick={() => setPaso((p) => Math.max(0, p - 1))} disabled={paso === 0}>
            ◀ Anterior
          </button>
          <button type="button" onClick={() => setReproducirPaso(!reproducirPaso)}>
            {reproducirPaso ? "❚❚ Pausar tour" : "▶ Tour guiado"}
          </button>
          <button type="button" onClick={() => setPaso((p) => Math.min(totalPasos - 1, p + 1))} disabled={paso === totalPasos - 1}>
            Siguiente ▶
          </button>
        </div>
      </div>

      {/* =====================================================================
          PASO 1: CONJUNTOS DE PARTIDA (Solo la película buscada)
         ===================================================================== */}
      {paso === 0 && (
        <section className="etapa">
          <p>
            {esPersonalizado
              ? "Cada elemento se transforma en un conjunto de shingles/valores únicos."
              : peliculaObjetivo
              ? `Partimos de «${peliculaBase?.titulo}», representada como el conjunto S de usuarios que la valoraron bien (≥ 4 estrellas).`
              : "Cada película se representa como el conjunto de usuarios que le dieron una valoración alta (≥ 4 estrellas)."}
          </p>

          {peliculasPaso1.map((p) => (
            <div
              key={p.id}
              style={{
                border: "1px solid rgba(65, 89, 210, 0.35)",
                borderRadius: "14px",
                padding: "14px",
                marginTop: "10px",
                background: "rgba(65, 89, 210, 0.05)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                <strong style={{ fontSize: "1.05rem" }}>{p.titulo}</strong>
                <span style={{ fontFamily: "monospace", padding: "2px 8px", borderRadius: "999px", background: "rgba(65, 89, 210, 0.15)" }}>
                  |S| = {p.n_usuarios} {esPersonalizado ? "elementos" : "usuarios"}
                </span>
              </div>

              <div style={{ fontSize: "0.85rem", opacity: 0.8, marginBottom: "8px" }}>{etiquetaConjunto} (muestra del conjunto S):</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", fontFamily: "monospace" }}>
                {(p.muestra_usuarios || []).map((u, idx) => (
                  <span
                    key={idx}
                    style={{
                      padding: "3px 9px",
                      borderRadius: "8px",
                      border: "1px solid rgba(128,128,128,0.35)",
                      background: "rgba(255,255,255,0.06)",
                      fontSize: "0.88rem",
                    }}
                  >
                    {esPersonalizado ? u : `u_${u}`}
                  </span>
                ))}
                {p.n_usuarios > (p.muestra_usuarios || []).length && (
                  <span style={{ padding: "3px 8px", opacity: 0.7 }}>… (+{p.n_usuarios - p.muestra_usuarios.length} más)</span>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* =====================================================================
          PASO 2: FIRMAS MINHASH (Columna izquierda con películas parecidas +
          tiras animadas de colores y matriz paso a paso a la derecha)
         ===================================================================== */}
      {paso === 1 && (
        <section className="etapa">
          <p>
            Cada función hash <code>hᵢ</code> permuta los usuarios/shingles y extrae el <strong>mínimo</strong> para formar la firma MinHash de{" "}
            <strong>n = {n_funciones}</strong> posiciones. Cuando dos películas tienen gustos parecidos, sus celdas coinciden en color y valor.
          </p>

          <ControlesAnimacion tl={tlMinHash} etiqueta="Hash" />

          {/* Layout de 2 columnas: Izquierda = Película buscada + parecidas con tiras de firma; Derecha = Proceso de cálculo */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(270px, 1fr) minmax(300px, 1.35fr)",
              gap: "16px",
              alignItems: "start",
            }}
          >
            {/* COLUMNA IZQUIERDA: Película base y películas con gustos/shingles parecidos */}
            <div
              style={{
                border: "1px solid rgba(128,128,128,0.28)",
                borderRadius: "14px",
                padding: "12px",
                background: "rgba(128,128,128,0.04)",
              }}
            >
              <h4 style={{ margin: "0 0 8px", fontSize: "0.95rem" }}>
                {esPersonalizado ? "Elementos y sus firmas MinHash" : "Película buscada y candidatas parecidas"}
              </h4>
              <p className="nota" style={{ fontSize: "0.82rem", marginBottom: "10px" }}>
                Cada bloque es una posición <code>SIG[1..{filasReveladas}]</code>. El borde resaltado indica coincidencia exacta con{" "}
                <strong>{peliculaBase?.titulo}</strong>.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {peliculas.map((p, idxPel) => {
                  const esBase = p.id === peliculaBase?.id;
                  const firmaParcial = (p.firma || []).slice(0, filasReveladas);
                  const firmaBaseParcial = (peliculaBase?.firma || []).slice(0, filasReveladas);
                  const coincidencias = firmaParcial.filter((v, idx) => v === firmaBaseParcial[idx]).length;
                  const simParcial = filasReveladas > 0 ? coincidencias / filasReveladas : 0;

                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: "10px",
                        borderRadius: "10px",
                        border: esBase ? "2px solid #4159d2" : "1px solid rgba(128,128,128,0.28)",
                        background: esBase ? "rgba(65, 89, 210, 0.08)" : "rgba(255,255,255,0.02)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "6px", marginBottom: "4px" }}>
                        <strong style={{ fontSize: "0.88rem" }}>
                          {esBase ? `★ ${p.titulo}` : p.titulo}
                        </strong>
                        {!esBase && (
                          <span
                            style={{
                              fontFamily: "monospace",
                              fontSize: "0.78rem",
                              padding: "1px 6px",
                              borderRadius: "6px",
                              background: "rgba(26, 158, 114, 0.18)",
                              color: "#1a9e72",
                              fontWeight: "bold",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {coincidencias}/{filasReveladas} ({Math.round(simParcial * 100)}%)
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: "0.75rem", opacity: 0.72, marginBottom: "6px" }}>
                        {esPersonalizado ? `${p.n_usuarios} shingles` : `${p.n_usuarios} usuarios en común/catálogo`}
                      </div>

                      {/* Tira visual de bloques de colores (estilo LSH-PlagioDocumentos) */}
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px" }}>
                        {Array.from({ length: n_funciones }, (_, i) => {
                          const revelado = i < filasReveladas;
                          const val = p.firma?.[i];
                          const coincide = revelado && !esBase && val === peliculaBase?.firma?.[i];
                          const esActual = i === filaActualIdx;

                          return (
                            <span
                              key={i}
                              title={revelado ? `h${i + 1}: ${val}${coincide ? " (¡Coincide!)" : ""}` : `h${i + 1}: pendiente`}
                              style={{
                                width: n_funciones > 40 ? "9px" : "14px",
                                height: "22px",
                                borderRadius: "3px",
                                background: revelado ? colorHash(val) : "rgba(128,128,128,0.18)",
                                border: esActual
                                  ? "2px solid #ffffff"
                                  : coincide
                                  ? "2px solid #1a9e72"
                                  : "1px solid transparent",
                                transform: esActual ? "scale(1.18)" : "scale(1)",
                                transition: "all 0.15s ease",
                                display: "inline-block",
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* COLUMNA DERECHA: Cálculo en vivo de la función hash actual h_i y tabla de valores */}
            <div
              style={{
                border: "1px solid rgba(128,128,128,0.28)",
                borderRadius: "14px",
                padding: "12px",
              }}
            >
              {/* Tarjeta destacada de la función hash que se está evaluando en este cuadro */}
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "rgba(65, 89, 210, 0.1)",
                  border: "1px solid rgba(65, 89, 210, 0.3)",
                  marginBottom: "12px",
                }}
              >
                <div style={{ fontFamily: "monospace", fontWeight: "bold", fontSize: "0.95rem" }}>
                  Evaluando función hash h<sub>{filaActualIdx + 1}</sub>(S) = min(hash<sub>{filaActualIdx + 1}</sub>(u))
                </div>
                <div style={{ fontSize: "0.84rem", marginTop: "4px", opacity: 0.85 }}>
                  Para <strong>{peliculaBase?.titulo}</strong>, el valor mínimo obtenido en esta fila es{" "}
                  <code style={{ fontWeight: "bold", padding: "1px 6px", borderRadius: "4px", background: "rgba(0,0,0,0.15)" }}>
                    {peliculaBase?.firma?.[filaActualIdx] ?? "—"}
                  </code>
                </div>
              </div>

              {/* Tabla compacta con las filas calculadas hasta el momento */}
              <div className="tabla-scroll" style={{ maxHeight: "420px", overflowY: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Hash</th>
                      {peliculas.map((p) => (
                        <th key={p.id} style={{ fontSize: "0.8rem" }}>
                          {p.titulo.length > 22 ? `${p.titulo.slice(0, 22)}…` : p.titulo}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: filasReveladas }, (_, i) => {
                      const valBase = peliculaBase?.firma?.[i];
                      const esFilaReciente = i === filaActualIdx;

                      return (
                        <tr
                          key={i}
                          style={{
                            background: esFilaReciente ? "rgba(65, 89, 210, 0.16)" : undefined,
                            fontWeight: esFilaReciente ? "bold" : "normal",
                          }}
                        >
                          <td style={{ fontFamily: "monospace" }}>h{i + 1}</td>
                          {peliculas.map((p) => {
                            const val = p.firma?.[i];
                            const coincide = p.id !== peliculaBase?.id && val !== undefined && val === valBase;
                            return (
                              <td
                                key={p.id}
                                style={{
                                  fontFamily: "monospace",
                                  background: coincide ? "rgba(26, 158, 114, 0.22)" : undefined,
                                  color: coincide ? "#1a9e72" : undefined,
                                  fontWeight: coincide ? "bold" : undefined,
                                }}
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
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          PASO 3: DIVISIÓN EN BANDAS (Con resaltado visual de bandas idénticas)
         ===================================================================== */}
      {paso === 2 && (
        <section className="etapa">
          <p>
            Cada firma de <strong>{n_funciones}</strong> filas se corta en <strong>b = {b}</strong> bandas de <strong>r = {r}</strong> filas.
            Dos películas solo coinciden en una banda si sus <strong>{r} valores son idénticos</strong> (regla <strong>AND</strong>).
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: "10px",
              marginTop: "12px",
            }}
          >
            {bandas.map((banda) => {
              const trozoBase = (banda.trozos || []).find((t) => t.pelicula_id === peliculaBase?.id);
              const claveBase = trozoBase ? trozoBase.valores.join(",") : "";
              const hayCoincidencia =
                claveBase !== "" &&
                (banda.trozos || []).some((t) => t.pelicula_id !== peliculaBase?.id && t.valores.join(",") === claveBase);

              return (
                <div
                  key={banda.banda}
                  style={{
                    border: hayCoincidencia ? "2px solid #1a9e72" : "1px solid rgba(128,128,128,0.28)",
                    background: hayCoincidencia ? "rgba(26, 158, 114, 0.1)" : "rgba(128,128,128,0.03)",
                    borderRadius: "12px",
                    padding: "10px",
                    fontSize: "0.84rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                    <strong>Banda {banda.banda}</strong>
                    <span style={{ opacity: 0.7, fontFamily: "monospace", fontSize: "0.78rem" }}>
                      filas {banda.filas?.[0]}–{banda.filas?.[banda.filas.length - 1]}
                    </span>
                  </div>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "4px" }}>
                    {(banda.trozos || []).map((t) => {
                      const esBase = t.pelicula_id === peliculaBase?.id;
                      const coincide = !esBase && claveBase !== "" && t.valores.join(",") === claveBase;
                      return (
                        <li
                          key={t.pelicula_id}
                          style={{
                            padding: "2px 6px",
                            borderRadius: "6px",
                            background: coincide ? "rgba(26, 158, 114, 0.22)" : esBase ? "rgba(65, 89, 210, 0.12)" : "transparent",
                            fontWeight: esBase || coincide ? "bold" : "normal",
                          }}
                        >
                          <span style={{ display: "block", fontSize: "0.78rem" }}>
                            {t.titulo.length > 26 ? `${t.titulo.slice(0, 26)}…` : t.titulo}
                          </span>
                          <code style={{ fontSize: "0.8rem" }}>({(t.valores || []).join(", ")})</code>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          PASO 4: CUBOS (BUCKETS) Y EMBUDO DE CANDIDATAS
         ===================================================================== */}
      {paso === 3 && (
        <section className="etapa">
          <p>
            Cada tupla de {r} valores cae en un cubo (<em>bucket</em>). Basta con que dos películas caigan en el mismo cubo en{" "}
            <strong>al menos 1 banda</strong> (regla <strong>OR</strong>) para convertirse en pareja candidata.
          </p>

          {/* Embudo visual de reducción de candidatas */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", margin: "12px 0 16px" }}>
            <div
              style={{
                width: "100%",
                padding: "8px 14px",
                borderRadius: "10px",
                background: "rgba(128,128,128,0.35)",
                fontWeight: "bold",
                fontSize: "0.9rem",
              }}
            >
              {peliculas.length} {esPersonalizado ? "elementos analizados" : "películas en esta muestra"}
            </div>
            <div
              style={{
                width: `${Math.max((candidatasFiltradas.length / Math.max(peliculasComparadas.length, 1)) * 100, 28)}%`,
                padding: "8px 14px",
                borderRadius: "10px",
                background: "#1a9e72",
                color: "#fff",
                fontWeight: "bold",
                fontSize: "0.9rem",
                transition: "width 0.6s ease",
              }}
            >
              {candidatasFiltradas.length} candidata(s) colisionaron con «{peliculaBase?.titulo}»
            </div>
          </div>

          {cubos_con_colision.length === 0 ? (
            <p className="vacio">Ningún par coincidió en ninguna banda. Prueba con más bandas (b) o menos filas por banda (r).</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {cubos_con_colision.map((c, i) => {
                const incluyeBase = peliculaBase && (c.peliculas || []).includes(peliculaBase.titulo);
                return (
                  <div
                    key={i}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: incluyeBase ? "1px solid #1a9e72" : "1px solid rgba(128,128,128,0.25)",
                      background: incluyeBase ? "rgba(26, 158, 114, 0.08)" : "transparent",
                    }}
                  >
                    <strong>Banda {c.banda}</strong> · Cubo <code>({(c.clave || []).join(", ")})</code>:{" "}
                    <span>{(c.peliculas || []).join(" · ")}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          PASO 5: RECOMENDACIONES Y COMPARACIÓN VISUAL JACCARD REAL VS ESTIMADO
         ===================================================================== */}
      {paso === 4 && (
        <section className="etapa">
          <p>
            {peliculaObjetivo
              ? `Para las candidatas que compartieron cubo con «${peliculaBase?.titulo}», LSH verifica su similitud de Jaccard real frente al umbral (${fmt(umbral, 2)}):`
              : "Las parejas que comparten al menos un cubo se verifican con el Jaccard real frente al estimado por la firma MinHash."}
          </p>

          {candidatasFiltradas.length === 0 ? (
            <p className="vacio">No hubo coincidencias en cubos para «{peliculaBase?.titulo}».</p>
          ) : (
            <div className="tabla-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{peliculaObjetivo ? "Película recomendada" : "Pareja candidata"}</th>
                    <th>Bandas en común</th>
                    <th>Jaccard real (exacto)</th>
                    <th>Jaccard estimado (MinHash)</th>
                    {peliculaObjetivo && <th>Veredicto</th>}
                  </tr>
                </thead>
                <tbody>
                  {candidatasFiltradas.map((c, i) => {
                    const recomendada =
                      c.tituloA === peliculaBase?.titulo
                        ? c.tituloB
                        : c.tituloB === peliculaBase?.titulo
                        ? c.tituloA
                        : `${c.tituloA} y ${c.tituloB}`;
                    const pasaUmbral = c.jaccardReal >= umbral;

                    return (
                      <tr key={i}>
                        <td>
                          <strong>{recomendada}</strong>
                        </td>
                        <td style={{ fontFamily: "monospace" }}>
                          {Array.isArray(c.bandasComun) ? `${c.bandasComun.length} (${c.bandasComun.join(", ")})` : c.bandasComun}
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span
                              style={{
                                display: "inline-block",
                                width: "90px",
                                height: "10px",
                                borderRadius: "6px",
                                background: "rgba(128,128,128,0.25)",
                                overflow: "hidden",
                              }}
                            >
                              <span
                                style={{
                                  display: "block",
                                  height: "100%",
                                  width: `${Math.min(100, c.jaccardReal * 100)}%`,
                                  background: "#0d9c86",
                                }}
                              />
                            </span>
                            <strong style={{ fontFamily: "monospace" }}>{fmt(c.jaccardReal, 3)}</strong>
                          </div>
                        </td>
                        <td>
                          {c.jaccardEst !== null ? (
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  width: "90px",
                                  height: "10px",
                                  borderRadius: "6px",
                                  background: "rgba(128,128,128,0.25)",
                                  overflow: "hidden",
                                }}
                              >
                                <span
                                  style={{
                                    display: "block",
                                    height: "100%",
                                    width: `${Math.min(100, c.jaccardEst * 100)}%`,
                                    background: "#eb6b48",
                                  }}
                                />
                              </span>
                              <span style={{ fontFamily: "monospace" }}>{fmt(c.jaccardEst, 3)}</span>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        {peliculaObjetivo && (
                          <td>
                            <span
                              style={{
                                padding: "3px 9px",
                                borderRadius: "999px",
                                fontSize: "0.8rem",
                                fontWeight: "bold",
                                background: pasaUmbral ? "rgba(26, 158, 114, 0.2)" : "rgba(214, 66, 66, 0.2)",
                                color: pasaUmbral ? "#1a9e72" : "#d64242",
                              }}
                            >
                              {pasaUmbral ? `Recomendada (≥ ${fmt(umbral, 2)})` : `Descartada (< ${fmt(umbral, 2)})`}
                            </span>
                          </td>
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

      {/* Botones inferiores de navegación */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "1.5rem" }}>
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