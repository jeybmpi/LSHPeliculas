import { useEffect, useMemo, useState } from "react";
import { fmt } from "../logica.js";

const NOMBRES_PASOS = [
  { titulo: "Conjuntos de partida", sub: "Usuarios / Shingles" },
  { titulo: "Firmas MinHash", sub: "Hashing y tiras de firma" },
  { titulo: "Bandas", sub: "b bandas de r filas (AND)" },
  { titulo: "Cubos (Buckets)", sub: "Colisiones y embudo (OR)" },
  { titulo: "Curva S y Recomendaciones", sub: "Umbral, aceptación y descarte" },
];

const VELOCIDADES = [
  { label: "Lenta", x: 0.4 },
  { label: "Normal", x: 1 },
  { label: "Rápida", x: 2.5 },
];

const colorHash = (val) => {
  const n = Math.abs(Number(val) || 0);
  const hue = (n * 137.508) % 360;
  return `hsl(${Math.round(hue)} 68% 52%)`;
};

const probCurvaS = (s, b, r) => {
  if (!b || !r) return 0;
  return 1 - Math.pow(1 - Math.pow(s, r), b);
};

export default function EtapasPasoAPaso({ resultado, peliculaObjetivo, umbral = 0.3 }) {
  const [paso, setPaso] = useState(0);
  const [reproducirTour, setReproducirTour] = useState(false);

  // Estados de la animación MinHash (Paso 2)
  const [hashIdx, setHashIdx] = useState(0);
  const [animandoMinHash, setAnimandoMinHash] = useState(false);
  const [velocidad, setVelocidad] = useState(1);

  // Estados de la animación de la Curva en S (Paso 5)
  const [sBarrido, setSBarrido] = useState(1);
  const [animandoCurvaS, setAnimandoCurvaS] = useState(false);

  const {
    peliculas: peliculasRaw = [],
    firmas = {},
    formulas_hash = [],
    bandas = [],
    cubos_con_colision = [],
    candidatas = [],
  } = resultado || {};

  const b = Number(resultado?.b ?? resultado?.parametros?.b ?? 0);
  const r = Number(resultado?.r ?? resultado?.parametros?.r ?? 0);
  const umbralTeorico = b > 0 && r > 0 ? Math.pow(1 / b, 1 / r) : umbral;

  // Asegura que cada película tenga su vector `firma` completo
  const peliculas = useMemo(() => {
    return peliculasRaw.map((p) => {
      if (Array.isArray(p.firma) && p.firma.length > 0) return p;
      const desdeDict = firmas?.[p.id] ?? firmas?.[String(p.id)];
      if (Array.isArray(desdeDict) && desdeDict.length > 0) {
        return { ...p, firma: desdeDict };
      }
      return { ...p, firma: [] };
    });
  }, [peliculasRaw, firmas]);

  const totalHashes = Math.max(
    Number(resultado?.n_funciones) || 0,
    Number(resultado?.parametros?.n_hashes) || 0,
    peliculas[0]?.firma?.length || 0,
    b * r,
    1
  );
  const maxHashIdx = totalHashes - 1;

  // Reinicia al cambiar de búsqueda
  useEffect(() => {
    setPaso(0);
    setReproducirTour(false);
    setHashIdx(0);
    setAnimandoMinHash(false);
    setSBarrido(0);
    setAnimandoCurvaS(false);
  }, [resultado]);

  // Arranca animaciones automáticamente al entrar al Paso 2 o al Paso 5
  useEffect(() => {
    if (paso === 1 && maxHashIdx > 0) {
      setHashIdx(0);
      setAnimandoMinHash(true);
    } else {
      setAnimandoMinHash(false);
    }

    if (paso === 4) {
      setSBarrido(0);
      setAnimandoCurvaS(true);
    } else {
      setAnimandoCurvaS(false);
    }
  }, [paso, maxHashIdx]);

  // Temporizador de avance de la barra MinHash (Paso 2)
  useEffect(() => {
    if (!animandoMinHash) return;
    if (hashIdx >= maxHashIdx) {
      setAnimandoMinHash(false);
      return;
    }

    const baseMs = totalHashes > 30 ? 60 : 320;
    const timer = setTimeout(() => {
      setHashIdx((prev) => {
        const sig = prev + 1;
        if (sig >= maxHashIdx) setAnimandoMinHash(false);
        return Math.min(sig, maxHashIdx);
      });
    }, baseMs / velocidad);

    return () => clearTimeout(timer);
  }, [animandoMinHash, hashIdx, maxHashIdx, totalHashes, velocidad]);

  // Temporizador de barrido de la Curva en S (Paso 5)
  useEffect(() => {
    if (!animandoCurvaS) return;
    if (sBarrido >= 1) {
      setAnimandoCurvaS(false);
      return;
    }

    const timer = setTimeout(() => {
      setSBarrido((prev) => {
        const sig = Math.min(1, Number((prev + 0.015).toFixed(3)));
        if (sig >= 1) setAnimandoCurvaS(false);
        return sig;
      });
    }, 35);

    return () => clearTimeout(timer);
  }, [animandoCurvaS, sBarrido]);

  // Tour guiado entre pasos
  useEffect(() => {
    if (!reproducirTour) return;
    if (paso >= NOMBRES_PASOS.length - 1) {
      setReproducirTour(false);
      return;
    }
    const id = setTimeout(() => setPaso((p) => p + 1), 6500);
    return () => clearTimeout(id);
  }, [reproducirTour, paso]);

  const esPersonalizado = resultado?.origen === "personalizado" || peliculas.some((p) => p.id < 0);
  const etiquetaConjunto = esPersonalizado ? "Shingles / Elementos" : "Usuarios que la valoraron bien";

  const peliculaBase =
    (peliculaObjetivo && !esPersonalizado
      ? peliculas.find((p) => p.id === peliculaObjetivo.id || p.titulo === peliculaObjetivo.titulo)
      : peliculas[0]) || peliculas[0];

  const peliculasComparadas = peliculas.filter((p) => p.id !== peliculaBase?.id);
  const peliculasPaso1 = peliculaObjetivo && !esPersonalizado && peliculaBase ? [peliculaBase] : peliculas;

  const obtenerPar = (c) => ({
    tituloA: c.a ?? "",
    tituloB: c.b ?? "",
    bandasComun: c.bandas_en_comun ?? [],
    jaccardEst: c.jaccard_estimado ?? null,
    jaccardReal: c.jaccard_real ?? 0,
  });

  const candidatasNormalizadas = candidatas.map(obtenerPar);

  const candidatasFiltradas = peliculaBase
    ? candidatasNormalizadas
        .filter((c) => c.tituloA === peliculaBase.titulo || c.tituloB === peliculaBase.titulo)
        .sort((x, y) => y.jaccardReal - x.jaccardReal)
    : candidatasNormalizadas;

  const totalPasos = NOMBRES_PASOS.length;
  const idxActual = Math.min(hashIdx, maxHashIdx);
  const filasReveladas = idxActual + 1;
  const enElFinal = idxActual >= maxHashIdx;
  const formulaActual = formulas_hash[idxActual];

  // Coordenadas SVG para la Curva en S (Paso 5)
  const svgW = 640;
  const svgH = 260;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const toX = (s) => padL + s * plotW;
  const toY = (p) => padT + (1 - p) * plotH;

  const pathCurvaS = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 100; i++) {
      const s = i / 100;
      const p = probCurvaS(s, b, r);
      pts.push(`${i === 0 ? "M" : "L"} ${toX(s).toFixed(1)} ${toY(p).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [b, r]);

  const pathCurvaSProgreso = useMemo(() => {
    const pasos = Math.max(1, Math.round(sBarrido * 100));
    const pts = [];
    for (let i = 0; i <= pasos; i++) {
      const s = Math.min(sBarrido, i / 100);
      const p = probCurvaS(s, b, r);
      pts.push(`${i === 0 ? "M" : "L"} ${toX(s).toFixed(1)} ${toY(p).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [sBarrido, b, r]);

  const probActualS = probCurvaS(sBarrido, b, r);

  return (
    <div className="etapas" style={{ marginTop: "1.25rem" }}>
      {/* Estilos sobrios con borde en degradé animado */}
      <style>{`
        @keyframes flujoDegradeBase {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        .tarjeta-base-degrade {
          position: relative;
          border: 1px solid transparent !important;
          background: rgba(255, 255, 255, 0.02) !important;
        }

        .tarjeta-base-degrade::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 2px;
          background: linear-gradient(120deg, #4159d2, #06b6d4, #6366f1, #4159d2);
          background-size: 240% 240%;
          animation: flujoDegradeBase 5s ease infinite;
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          pointer-events: none;
        }

        .col-base-header {
          position: relative;
          background: linear-gradient(135deg, rgba(65, 89, 210, 0.22), rgba(6, 182, 212, 0.16)) !important;
          border-top: 2px solid #4159d2 !important;
          border-left: 2px solid #4159d2 !important;
          border-right: 2px solid #06b6d4 !important;
          border-bottom: 2px solid rgba(6, 182, 212, 0.55) !important;
        }

        .col-base-celda {
          background-color: rgba(65, 89, 210, 0.08) !important;
          border-left: 2px solid rgba(65, 89, 210, 0.78) !important;
          border-right: 2px solid rgba(6, 182, 212, 0.78) !important;
          transition: background-color 0.2s ease;
        }

        .col-base-celda-ultima {
          border-bottom: 2px solid #06b6d4 !important;
        }

        .insignia-base {
          display: inline-block;
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          padding: 1px 6px;
          border-radius: 999px;
          background: linear-gradient(90deg, #4159d2, #0891b2);
          color: #ffffff;
          margin-bottom: 3px;
        }
      `}</style>

      {/* Stepper de los 5 pasos */}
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
                setReproducirTour(false);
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

      {/* Cabecera del paso actual */}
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
          <button type="button" onClick={() => setReproducirTour(!reproducirTour)}>
            {reproducirTour ? "❚❚ Pausar tour" : "▶ Tour guiado"}
          </button>
          <button type="button" onClick={() => setPaso((p) => Math.min(totalPasos - 1, p + 1))} disabled={paso === totalPasos - 1}>
            Siguiente ▶
          </button>
        </div>
      </div>

      {/* =====================================================================
          PASO 1: CONJUNTOS DE PARTIDA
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
              className="tarjeta-base-degrade"
              style={{
                borderRadius: "14px",
                padding: "14px",
                marginTop: "10px",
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
          PASO 2: FIRMAS MINHASH
         ===================================================================== */}
      {paso === 1 && (
        <section className="etapa">
          <p>
            Cada función hash <code>hᵢ</code> permuta los usuarios/shingles y extrae el <strong>mínimo</strong> para formar la firma MinHash de{" "}
            <strong>n = {totalHashes}</strong> posiciones. La columna resaltada con borde degradado es{" "}
            <strong>{peliculaBase?.titulo}</strong> (referencia de comparación).
          </p>

          {/* Barra de control interactiva */}
          <div
            role="group"
            aria-label="Control de la animación MinHash"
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
            <button
              type="button"
              onClick={() => {
                setAnimandoMinHash(false);
                setHashIdx((v) => Math.max(0, v - 1));
              }}
              disabled={idxActual <= 0}
            >
              ← Atrás
            </button>

            <button
              type="button"
              className="principal"
              onClick={() => {
                if (animandoMinHash) {
                  setAnimandoMinHash(false);
                } else {
                  if (enElFinal) setHashIdx(0);
                  setAnimandoMinHash(true);
                }
              }}
              disabled={maxHashIdx <= 0}
            >
              {animandoMinHash ? "❚❚ Pausar" : enElFinal ? "↻ Repetir" : "▶ Reproducir"}
            </button>

            <button
              type="button"
              onClick={() => {
                setAnimandoMinHash(false);
                setHashIdx((v) => Math.min(maxHashIdx, v + 1));
              }}
              disabled={enElFinal}
            >
              Adelante →
            </button>

            <input
              type="range"
              min={0}
              max={maxHashIdx}
              step={1}
              value={idxActual}
              onChange={(e) => {
                setAnimandoMinHash(false);
                setHashIdx(Number(e.target.value));
              }}
              style={{ flex: 1, minWidth: "140px", accentColor: "#4159d2", cursor: "pointer" }}
              aria-label="Progreso de la animación MinHash"
            />

            <span style={{ fontFamily: "monospace", fontSize: "0.9rem", minWidth: "105px", textAlign: "right" }}>
              Hash {filasReveladas} / {totalHashes}
            </span>

            <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.85rem" }}>
              Velocidad
              <select value={velocidad} onChange={(e) => setVelocidad(Number(e.target.value))}>
                {VELOCIDADES.map((o) => (
                  <option key={o.x} value={o.x}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 2 Columnas */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(270px, 1fr) minmax(300px, 1.35fr)",
              gap: "16px",
              alignItems: "start",
            }}
          >
            {/* Izquierda: Película buscada + películas parecidas */}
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
                Cada bloque es <code>SIG[1..{filasReveladas}]</code>. El borde verde indica coincidencia exacta con{" "}
                <strong>{peliculaBase?.titulo}</strong>.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {peliculas.map((p) => {
                  const esBase = p.id === peliculaBase?.id;
                  const firmaParcial = (p.firma || []).slice(0, filasReveladas);
                  const firmaBaseParcial = (peliculaBase?.firma || []).slice(0, filasReveladas);
                  const coincidencias = firmaParcial.filter((v, idx) => v !== undefined && v === firmaBaseParcial[idx]).length;
                  const simParcial = filasReveladas > 0 ? coincidencias / filasReveladas : 0;

                  return (
                    <div
                      key={p.id}
                      className={esBase ? "tarjeta-base-degrade" : undefined}
                      style={{
                        padding: "10px",
                        borderRadius: "10px",
                        border: esBase ? undefined : "1px solid rgba(128,128,128,0.28)",
                        background: "rgba(255,255,255,0.02)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "6px", marginBottom: "4px" }}>
                        <strong style={{ fontSize: "0.88rem" }}>
                          {esBase && <span className="insignia-base" style={{ marginRight: "6px" }}>BUSCADA</span>}
                          {p.titulo}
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
                        {esPersonalizado ? `${p.n_usuarios} shingles` : `${p.n_usuarios} usuarios`}
                      </div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px" }}>
                        {Array.from({ length: totalHashes }, (_, i) => {
                          const revelado = i < filasReveladas;
                          const val = p.firma?.[i];
                          const coincide = revelado && !esBase && val !== undefined && val === peliculaBase?.firma?.[i];
                          const esActual = i === idxActual;

                          return (
                            <span
                              key={i}
                              title={revelado ? `h${i + 1}: ${val ?? "—"}${coincide ? " (¡Coincide!)" : ""}` : `h${i + 1}: pendiente`}
                              style={{
                                width: totalHashes > 40 ? "9px" : "14px",
                                height: "22px",
                                borderRadius: "3px",
                                background: revelado ? colorHash(val) : "rgba(128,128,128,0.18)",
                                border: esActual
                                  ? "2px solid #ffffff"
                                  : coincide
                                  ? "2px solid #1a9e72"
                                  : "1px solid transparent",
                                transform: esActual ? "scale(1.18)" : "scale(1)",
                                transition: "transform 0.12s ease, background-color 0.12s ease",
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

            {/* Derecha: Cálculo en vivo y tabla acumulada */}
            <div
              style={{
                border: "1px solid rgba(128,128,128,0.28)",
                borderRadius: "14px",
                padding: "12px",
              }}
            >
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
                  h<sub>{idxActual + 1}</sub>(x) ={" "}
                  {formulaActual ? `(${formulaActual.a} · x + ${formulaActual.b}) mod 2147483647` : `min(hash_${idxActual + 1}(x))`}
                </div>
                <div style={{ fontSize: "0.84rem", marginTop: "4px", opacity: 0.85 }}>
                  Para <strong>{peliculaBase?.titulo}</strong>, el mínimo obtenido en esta fila es{" "}
                  <code style={{ fontWeight: "bold", padding: "1px 6px", borderRadius: "4px", background: "rgba(0,0,0,0.15)" }}>
                    {peliculaBase?.firma?.[idxActual] ?? "—"}
                  </code>
                </div>
              </div>

              <div className="tabla-scroll" style={{ maxHeight: "420px", overflowY: "auto" }}>
                <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
                  <thead>
                    <tr>
                      <th>Hash</th>
                      {peliculas.map((p) => {
                        const esBase = p.id === peliculaBase?.id;
                        return (
                          <th
                            key={p.id}
                            className={esBase ? "col-base-header" : undefined}
                            style={{ fontSize: "0.8rem", verticalAlign: "bottom" }}
                          >
                            {esBase && (
                              <div>
                                <span className="insignia-base">★ Película buscada</span>
                              </div>
                            )}
                            {p.titulo.length > 20 ? `${p.titulo.slice(0, 20)}…` : p.titulo}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: filasReveladas }, (_, i) => {
                      const valBase = peliculaBase?.firma?.[i];
                      const esFilaReciente = i === idxActual;
                      const esUltimaFila = i === filasReveladas - 1;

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
                            const esBase = p.id === peliculaBase?.id;
                            const val = p.firma?.[i];
                            const coincide = !esBase && val !== undefined && val === valBase;
                            return (
                              <td
                                key={p.id}
                                className={
                                  esBase
                                    ? `col-base-celda ${esUltimaFila ? "col-base-celda-ultima" : ""}`
                                    : undefined
                                }
                                style={{
                                  fontFamily: "monospace",
                                  background: coincide ? "rgba(26, 158, 114, 0.22)" : undefined,
                                  color: coincide ? "#1a9e72" : undefined,
                                  fontWeight: esBase || coincide ? "bold" : undefined,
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
          PASO 3: BANDAS
         ===================================================================== */}
      {paso === 2 && (
        <section className="etapa">
          <p>
            Cada firma de <strong>{totalHashes}</strong> filas se corta en <strong>b = {b}</strong> bandas de <strong>r = {r}</strong> filas.
            Dos películas solo coinciden en una banda si sus <strong>{r} valores son idénticos</strong> a los de{" "}
            <strong>{peliculaBase?.titulo}</strong> (regla <strong>AND</strong>).
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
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
                    background: hayCoincidencia ? "rgba(26, 158, 114, 0.08)" : "rgba(128,128,128,0.03)",
                    borderRadius: "12px",
                    padding: "10px",
                    fontSize: "0.84rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                    <strong>Banda {banda.banda}</strong>
                    <span style={{ opacity: 0.7, fontFamily: "monospace", fontSize: "0.78rem" }}>
                      filas {banda.filas?.[0]}–{banda.filas?.[banda.filas.length - 1]}
                    </span>
                  </div>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    {(banda.trozos || []).map((t) => {
                      const esBase = t.pelicula_id === peliculaBase?.id;
                      const coincide = !esBase && claveBase !== "" && t.valores.join(",") === claveBase;
                      return (
                        <li
                          key={t.pelicula_id}
                          className={esBase ? "tarjeta-base-degrade" : undefined}
                          style={{
                            padding: "5px 8px",
                            borderRadius: "8px",
                            background: coincide ? "rgba(26, 158, 114, 0.22)" : undefined,
                            border: coincide ? "1px solid rgba(26, 158, 114, 0.55)" : undefined,
                            fontWeight: esBase || coincide ? "bold" : "normal",
                          }}
                        >
                          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px", fontSize: "0.78rem" }}>
                            <span>{t.titulo.length > 24 ? `${t.titulo.slice(0, 24)}…` : t.titulo}</span>
                            {esBase && <span className="insignia-base" style={{ marginBottom: 0 }}>★ Base</span>}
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
          PASO 4: CUBOS Y EMBUDO
         ===================================================================== */}
      {paso === 3 && (
        <section className="etapa">
          <p>
            Cada tupla de {r} valores cae en un cubo (<em>bucket</em>). Basta con que dos películas caigan en el mismo cubo en{" "}
            <strong>al menos 1 banda</strong> (regla <strong>OR</strong>) para convertirse en pareja candidata.
          </p>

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
          PASO 5: CURVA EN S (ACEPTACIÓN / DESCARTE) Y RECOMENDACIONES
         ===================================================================== */}
      {paso === 4 && (
        <section className="etapa">
          <p>
            La <strong>Curva en S</strong> <span style={{ fontFamily: "monospace" }}>P(candidata) = 1 − (1 − s<sup>r</sup>)<sup>b</sup></span>{" "}
            muestra el filtro final de LSH con <strong>b = {b}</strong> y <strong>r = {r}</strong>: las películas con similitud{" "}
            <strong>s ≥ {fmt(umbral, 2)}</strong> quedan en la <strong>zona verde (Aceptadas)</strong>, mientras que las que caen por debajo{" "}
            <strong>(s &lt; {fmt(umbral, 2)})</strong> quedan en la <strong>zona roja (Descartadas)</strong>.
          </p>

          {/* Barra de control de la animación de la Curva en S */}
          <div
            role="group"
            aria-label="Animación de la Curva en S"
            style={{
              display: "flex",
              gap: "10px",
              flexWrap: "wrap",
              alignItems: "center",
              margin: "12px 0 14px",
              padding: "10px 12px",
              border: "1px solid rgba(128,128,128,0.28)",
              borderRadius: "12px",
              background: "rgba(128,128,128,0.06)",
            }}
          >
            <button
              type="button"
              className="principal"
              onClick={() => {
                if (animandoCurvaS) {
                  setAnimandoCurvaS(false);
                } else {
                  if (sBarrido >= 1) setSBarrido(0);
                  setAnimandoCurvaS(true);
                }
              }}
            >
              {animandoCurvaS ? "❚❚ Pausar barrido" : sBarrido >= 1 ? "↻ Repetir barrido" : "▶ Animar Curva S"}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={sBarrido}
              onChange={(e) => {
                setAnimandoCurvaS(false);
                setSBarrido(Number(e.target.value));
              }}
              style={{ flex: 1, minWidth: "150px", accentColor: "#4159d2", cursor: "pointer" }}
              aria-label="Similitud s en la Curva en S"
            />

            <span style={{ fontFamily: "monospace", fontSize: "0.88rem" }}>
              s = <strong>{fmt(sBarrido, 2)}</strong> · P(cand) = <strong>{(probActualS * 100).toFixed(1)}%</strong>
            </span>
          </div>

          {/* Gráfica SVG interactiva de la Curva en S */}
          <div
            style={{
              border: "1px solid rgba(128,128,128,0.28)",
              borderRadius: "14px",
              padding: "12px",
              marginBottom: "1.25rem",
              background: "rgba(128,128,128,0.03)",
            }}
          >
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              style={{ width: "100%", height: "auto", maxHeight: "290px", display: "block", overflow: "visible" }}
              role="img"
              aria-label="Curva en S mostrando zona de descarte y zona de aceptación"
            >
              {/* Zona roja: Descartadas (s < umbral) */}
              <rect
                x={toX(0)}
                y={padT}
                width={Math.max(0, toX(umbral) - toX(0))}
                height={plotH}
                fill="rgba(214, 66, 66, 0.10)"
              />
              <text
                x={toX(umbral / 2)}
                y={padT + 16}
                textAnchor="middle"
                fill="#d64242"
                fontSize="11"
                fontWeight="bold"
              >
                ZONA DE DESCARTE (&lt; {fmt(umbral, 2)})
              </text>

              {/* Zona verde: Aceptadas (s >= umbral) */}
              <rect
                x={toX(umbral)}
                y={padT}
                width={Math.max(0, toX(1) - toX(umbral))}
                height={plotH}
                fill="rgba(26, 158, 114, 0.12)"
              />
              <text
                x={toX((umbral + 1) / 2)}
                y={padT + 16}
                textAnchor="middle"
                fill="#1a9e72"
                fontSize="11"
                fontWeight="bold"
              >
                ZONA ACEPTADA (≥ {fmt(umbral, 2)})
              </text>

              {/* Rejilla horizontal y etiquetas Y */}
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <g key={v}>
                  <line
                    x1={padL}
                    y1={toY(v)}
                    x2={svgW - padR}
                    y2={toY(v)}
                    stroke="rgba(128,128,128,0.22)"
                    strokeDasharray="3 3"
                  />
                  <text x={padL - 8} y={toY(v) + 4} textAnchor="end" fill="currentColor" opacity="0.7" fontSize="11">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              ))}

              {/* Etiquetas eje X */}
              {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
                <text key={v} x={toX(v)} y={svgH - 12} textAnchor="middle" fill="currentColor" opacity="0.7" fontSize="11">
                  {v.toFixed(1)}
                </text>
              ))}
              <text x={padL + plotW / 2} y={svgH - 1} textAnchor="middle" fill="currentColor" opacity="0.75" fontSize="11">
                Similitud de Jaccard (s)
              </text>

              {/* Línea umbral teórico t ≈ (1/b)^(1/r) */}
              {umbralTeorico > 0 && umbralTeorico < 1 && (
                <g>
                  <line
                    x1={toX(umbralTeorico)}
                    y1={padT}
                    x2={toX(umbralTeorico)}
                    y2={padT + plotH}
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={toX(umbralTeorico) + 4}
                    y={padT + plotH - 8}
                    fill="#f59e0b"
                    fontSize="10"
                    fontWeight="bold"
                  >
                    t≈{fmt(umbralTeorico, 2)}
                  </text>
                </g>
              )}

              {/* Línea vertical del umbral de aceptación */}
              <line
                x1={toX(umbral)}
                y1={padT}
                x2={toX(umbral)}
                y2={padT + plotH}
                stroke="#1a9e72"
                strokeWidth="2"
                strokeDasharray="5 3"
              />

              {/* Curva S completa tenue de guía */}
              <path d={pathCurvaS} fill="none" stroke="rgba(65, 89, 210, 0.25)" strokeWidth="2.5" />

              {/* Curva S recorrida por la animación */}
              <path d={pathCurvaSProgreso} fill="none" stroke="#4159d2" strokeWidth="3.5" strokeLinecap="round" />

              {/* Línea vertical del barrido actual */}
              <line
                x1={toX(sBarrido)}
                y1={padT}
                x2={toX(sBarrido)}
                y2={padT + plotH}
                stroke="#06b6d4"
                strokeWidth="1.5"
              />

              {/* Puntos de las películas candidatas sobre la Curva en S */}
              {candidatasFiltradas.map((c, idx) => {
                const sVal = c.jaccardReal;
                const pVal = probCurvaS(sVal, b, r);
                const revelada = sBarrido >= sVal;
                const aceptada = sVal >= umbral;
                const tituloCorto =
                  c.tituloA === peliculaBase?.titulo
                    ? c.tituloB
                    : c.tituloB === peliculaBase?.titulo
                    ? c.tituloA
                    : c.tituloB;

                return (
                  <g
                    key={idx}
                    style={{
                      opacity: revelada ? 1 : 0.22,
                      transition: "opacity 0.25s ease, transform 0.25s ease",
                    }}
                  >
                    <circle
                      cx={toX(sVal)}
                      cy={toY(pVal)}
                      r={revelada ? 6.5 : 4.5}
                      fill={aceptada ? "#1a9e72" : "#d64242"}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {revelada && (
                      <text
                        x={toX(sVal)}
                        y={toY(pVal) - 10}
                        textAnchor={sVal > 0.78 ? "end" : sVal < 0.22 ? "start" : "middle"}
                        fill={aceptada ? "#1a9e72" : "#d64242"}
                        fontSize="10.5"
                        fontWeight="bold"
                      >
                        {tituloCorto.length > 18 ? `${tituloCorto.slice(0, 18)}…` : tituloCorto} ({fmt(sVal, 2)})
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Cabezal móvil sobre la curva */}
              <circle cx={toX(sBarrido)} cy={toY(probActualS)} r="5.5" fill="#06b6d4" stroke="#ffffff" strokeWidth="2" />
            </svg>
          </div>

          {/* Tabla de candidatas que se van clasificando al pasar el barrido */}
          {candidatasFiltradas.length === 0 ? (
            <p className="vacio">No hubo coincidencias en cubos para «{peliculaBase?.titulo}».</p>
          ) : (
            <div className="tabla-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{peliculaObjetivo ? "Película candidata" : "Pareja candidata"}</th>
                    <th>Bandas en común</th>
                    <th>Jaccard real (s)</th>
                    <th>Prob. Curva S</th>
                    {peliculaObjetivo && <th>Decisión</th>}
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
                    const evaluada = sBarrido >= c.jaccardReal;
                    const pCurva = probCurvaS(c.jaccardReal, b, r);

                    return (
                      <tr
                        key={i}
                        style={{
                          opacity: evaluada ? 1 : 0.42,
                          transition: "opacity 0.25s ease",
                        }}
                      >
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
                                width: "85px",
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
                                  background: pasaUmbral ? "#1a9e72" : "#d64242",
                                }}
                              />
                            </span>
                            <strong style={{ fontFamily: "monospace" }}>{fmt(c.jaccardReal, 3)}</strong>
                          </div>
                        </td>
                        <td style={{ fontFamily: "monospace" }}>{(pCurva * 100).toFixed(1)}%</td>
                        {peliculaObjetivo && (
                          <td>
                            {!evaluada ? (
                              <span
                                style={{
                                  padding: "3px 9px",
                                  borderRadius: "999px",
                                  fontSize: "0.78rem",
                                  background: "rgba(128, 128, 128, 0.2)",
                                }}
                              >
                                Pendiente (s = {fmt(c.jaccardReal, 2)})
                              </span>
                            ) : (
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
                                {pasaUmbral ? `✓ Aceptada (≥ ${fmt(umbral, 2)})` : `✕ Descartada (< ${fmt(umbral, 2)})`}
                              </span>
                            )}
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

      {/* Botones inferiores */}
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