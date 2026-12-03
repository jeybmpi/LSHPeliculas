import { useEffect, useMemo, useState } from "react";
import { fmt } from "../logica.js";

const NOMBRES_PASOS = [
  { titulo: "Conjuntos de partida", sub: "Usuarios / Shingles" },
  { titulo: "Firmas MinHash", sub: "Hashing y tiras de firma" },
  { titulo: "Bandas", sub: "b bandas de r filas (AND)" },
  { titulo: "Cubos (Buckets)", sub: "Colisiones y embudo (OR)" },
  { titulo: "Curva S y Recomendaciones", sub: "Descartadas vs. Escogidas" },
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

const formatearTiempo = (ms) => {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return null;
  const val = Number(ms);
  return val >= 1000 ? `${(val / 1000).toFixed(2)} s` : `${val.toFixed(1)} ms`;
};

export default function EtapasPasoAPaso({ resultado, peliculaObjetivo, umbral = 0.3, tiempoMs = null }) {
  const [paso, setPaso] = useState(0);
  const [reproducirTour, setReproducirTour] = useState(false);

  // Estados de la animación MinHash (Paso 2)
  const [hashIdx, setHashIdx] = useState(0);
  const [animandoMinHash, setAnimandoMinHash] = useState(false);
  const [velocidad, setVelocidad] = useState(1);

  // Estados de la animación de cubos y puerta OR (Paso 4)
  const [bandaOrIdx, setBandaOrIdx] = useState(0);
  const [animandoOr, setAnimandoOr] = useState(false);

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
    jaccard_real = null,
    estimaciones = [],
  } = resultado || {};

  const b = Number(resultado?.b ?? resultado?.parametros?.b ?? 0);
  const r = Number(resultado?.r ?? resultado?.parametros?.r ?? 0);
  const tiempoTexto = formatearTiempo(tiempoMs ?? resultado?.tiempo_ms ?? null);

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

  // Total de películas/elementos del banco a los que se les aplicó MinHash
  const totalBancoMinHash = Math.max(
    Number(
      resultado?.total_peliculas ??
        resultado?.n_peliculas ??
        resultado?.tamano_banco ??
        resultado?.parametros?.n_peliculas ??
        0
    ),
    peliculas.length
  );

  const totalHashes = Math.max(
    Number(resultado?.n_funciones) || 0,
    Number(resultado?.parametros?.n_hashes) || 0,
    peliculas[0]?.firma?.length || 0,
    b * r,
    1
  );
  const maxHashIdx = totalHashes - 1;

  const totalBandasPaso4 = Math.max(b, bandas.length, 1);
  const maxBandaOrIdx = totalBandasPaso4 - 1;

  // Reinicia al cambiar de búsqueda
  useEffect(() => {
    setPaso(0);
    setReproducirTour(false);
    setHashIdx(0);
    setAnimandoMinHash(false);
    setBandaOrIdx(0);
    setAnimandoOr(false);
    setSBarrido(0);
    setAnimandoCurvaS(false);
  }, [resultado]);

  // Arranca animaciones automáticamente al entrar al Paso 2, Paso 4 o Paso 5
  useEffect(() => {
    if (paso === 1 && maxHashIdx > 0) {
      setHashIdx(0);
      setAnimandoMinHash(true);
    } else {
      setAnimandoMinHash(false);
    }

    if (paso === 3 && maxBandaOrIdx > 0) {
      setBandaOrIdx(0);
      setAnimandoOr(true);
    } else {
      setAnimandoOr(false);
    }

    if (paso === 4) {
      setSBarrido(0);
      setAnimandoCurvaS(true);
    } else {
      setAnimandoCurvaS(false);
    }
  }, [paso, maxHashIdx, maxBandaOrIdx]);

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

  // Temporizador de avance de la puerta OR por banda (Paso 4)
  useEffect(() => {
    if (!animandoOr) return;
    if (bandaOrIdx >= maxBandaOrIdx) {
      setAnimandoOr(false);
      return;
    }

    const baseMs = totalBandasPaso4 > 25 ? 110 : 420;
    const timer = setTimeout(() => {
      setBandaOrIdx((prev) => {
        const sig = prev + 1;
        if (sig >= maxBandaOrIdx) setAnimandoOr(false);
        return Math.min(sig, maxBandaOrIdx);
      });
    }, baseMs / velocidad);

    return () => clearTimeout(timer);
  }, [animandoOr, bandaOrIdx, maxBandaOrIdx, totalBandasPaso4, velocidad]);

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

  // Datos estructurados por banda (usado en Paso 3 y Paso 4)
  const datosBandasPaso4 = useMemo(() => {
    return Array.from({ length: totalBandasPaso4 }, (_, idx) => {
      const numBanda = idx + 1;
      const bandaObj = bandas.find((item) => Number(item.banda) === numBanda) || bandas[idx];
      const cubos = cubos_con_colision.filter((c) => Number(c.banda) === numBanda);

      // Trozo de la película base en esta banda
      const trozoBase = (bandaObj?.trozos || []).find((t) => t.pelicula_id === peliculaBase?.id);
      const claveBase = trozoBase?.valores ? trozoBase.valores.join(", ") : null;

      // Películas comparadas que cayeron en el mismo cubo que la película base en esta banda
      const coincidenciasConBase = new Set();

      if (trozoBase && Array.isArray(bandaObj?.trozos)) {
        const claveStr = trozoBase.valores.join(",");
        for (const t of bandaObj.trozos) {
          if (t.pelicula_id !== peliculaBase?.id && t.valores.join(",") === claveStr) {
            coincidenciasConBase.add(t.titulo);
          }
        }
      }

      for (const c of cubos) {
        const lista = c.peliculas || [];
        if (peliculaBase && lista.includes(peliculaBase.titulo)) {
          for (const tit of lista) {
            if (tit !== peliculaBase.titulo) {
              coincidenciasConBase.add(tit);
            }
          }
        }
      }

      return {
        numBanda,
        claveBase,
        cubos,
        coincidenciasConBase: Array.from(coincidenciasConBase),
        hayColisionConBase: coincidenciasConBase.size > 0,
      };
    });
  }, [totalBandasPaso4, bandas, cubos_con_colision, peliculaBase]);

  // Resumen de candidatos detectados en el Paso 3 (cuántas bandas AND cumplió cada elemento)
  const resumenBandasPaso3 = useMemo(() => {
    const bandasConAcierto = datosBandasPaso4.filter((item) => item.hayColisionConBase);
    const porElemento = peliculasComparadas
      .map((p) => {
        const bandasCoincide = datosBandasPaso4
          .filter((item) => item.coincidenciasConBase.includes(p.titulo))
          .map((item) => item.numBanda);
        return {
          id: p.id,
          titulo: p.titulo,
          bandasCoincide,
          esCandidato: bandasCoincide.length > 0,
        };
      })
      .sort((aItem, bItem) => bItem.bandasCoincide.length - aItem.bandasCoincide.length);

    const candidatos = porElemento.filter((item) => item.esCandidato);
    return {
      bandasConAcierto,
      porElemento,
      candidatos,
    };
  }, [datosBandasPaso4, peliculasComparadas]);

  // Evaluación completa de TODAS las películas comparadas frente a peliculaBase para el Paso 5
  const evaluacionesPaso5 = useMemo(() => {
    if (!peliculaBase) return [];

    const idxBase = peliculas.findIndex((p) => p.id === peliculaBase.id);

    return peliculasComparadas
      .map((p) => {
        const cand = candidatasFiltradas.find(
          (c) =>
            (c.tituloA === peliculaBase.titulo && c.tituloB === p.titulo) ||
            (c.tituloB === peliculaBase.titulo && c.tituloA === p.titulo)
        );

        let jEst = cand?.jaccardEst ?? null;
        if (jEst === null && Array.isArray(peliculaBase.firma) && Array.isArray(p.firma) && p.firma.length > 0) {
          const len = Math.min(peliculaBase.firma.length, p.firma.length);
          let eq = 0;
          for (let k = 0; k < len; k++) {
            if (peliculaBase.firma[k] === p.firma[k]) eq++;
          }
          jEst = len > 0 ? eq / len : 0;
        }

        let jReal = cand?.jaccardReal ?? null;
        if (jReal === null && jaccard_real?.matriz && idxBase >= 0) {
          const idxOtra = peliculas.findIndex((x) => x.id === p.id);
          if (idxOtra >= 0 && jaccard_real.matriz[idxBase]?.[idxOtra] !== undefined) {
            jReal = Number(jaccard_real.matriz[idxBase][idxOtra]);
          }
        }
        if (jReal === null) {
          const estObj = (estimaciones || []).find(
            (e) =>
              (Array.isArray(e.par) &&
                ((e.par[0] === peliculaBase.id && e.par[1] === p.id) ||
                  (e.par[1] === peliculaBase.id && e.par[0] === p.id))) ||
              (e.a === peliculaBase.titulo && e.b === p.titulo) ||
              (e.b === peliculaBase.titulo && e.a === p.titulo)
          );
          if (estObj?.jaccard_real !== undefined && estObj?.jaccard_real !== null) {
            jReal = Number(estObj.jaccard_real);
          }
        }
        if (jReal === null) {
          jReal = jEst ?? 0;
        }

        const esCandidataLSH = Boolean(cand);
        const aceptada = jReal >= umbral;

        return {
          id: p.id,
          titulo: p.titulo,
          jaccardReal: jReal,
          jaccardEst: jEst,
          bandasComun: cand?.bandasComun ?? [],
          esCandidataLSH,
          aceptada,
          motivoDescarte: !aceptada
            ? esCandidataLSH
              ? `Colisionó en cubos, pero Jaccard (${fmt(jReal, 3)}) < ${fmt(umbral, 2)}`
              : `No alcanzó el umbral de Jaccard (${fmt(jReal, 3)} < ${fmt(umbral, 2)})`
            : "",
        };
      })
      .sort((aItem, bItem) => bItem.jaccardReal - aItem.jaccardReal);
  }, [peliculaBase, peliculas, peliculasComparadas, candidatasFiltradas, jaccard_real, estimaciones, umbral]);

  const peliculasDescartadas = useMemo(
    () => evaluacionesPaso5.filter((item) => !item.aceptada),
    [evaluacionesPaso5]
  );

  const peliculasEscogidas = useMemo(
    () => evaluacionesPaso5.filter((item) => item.aceptada),
    [evaluacionesPaso5]
  );

  const totalPasos = NOMBRES_PASOS.length;
  const idxActual = Math.min(hashIdx, maxHashIdx);
  const filasReveladas = idxActual + 1;
  const enElFinal = idxActual >= maxHashIdx;
  const formulaActual = formulas_hash[idxActual];

  // Variables de progreso para Paso 4 (OR)
  const bandaActualIdx = Math.min(bandaOrIdx, maxBandaOrIdx);
  const bandasEvaluadasCount = bandaActualIdx + 1;
  const enElFinalOr = bandaActualIdx >= maxBandaOrIdx;
  const bandaActivaInfo = datosBandasPaso4[bandaActualIdx];

  const bandasEvaluadasSlice = datosBandasPaso4.slice(0, bandasEvaluadasCount);
  const candidatasAcumuladasPaso4 = useMemo(() => {
    const mapa = new Map();
    for (const bItem of bandasEvaluadasSlice) {
      for (const titulo of bItem.coincidenciasConBase) {
        if (!mapa.has(titulo)) mapa.set(titulo, []);
        mapa.get(titulo).push(bItem.numBanda);
      }
    }
    return mapa;
  }, [bandasEvaluadasSlice]);

  // Coordenadas SVG para la Curva en S (Paso 5)
  const svgW = 680;
  const svgH = 270;
  const padL = 48;
  const padR = 24;
  const padT = 24;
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

          {/* Resumen de películas/elementos encontrados para aplicar MinHash */}
          <div
            role="status"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              padding: "10px 14px",
              borderRadius: "12px",
              border: "1px solid rgba(65, 89, 210, 0.38)",
              background: "rgba(65, 89, 210, 0.08)",
              margin: "10px 0 12px",
            }}
          >
            <span style={{ fontSize: "0.9rem" }}>
              {esPersonalizado ? (
                <>
                  Se encontraron <strong>{fmt(totalBancoMinHash, 0)}</strong> elemento(s) para calcular su firma MinHash
                  {totalBancoMinHash > peliculas.length && (
                    <> (mostrando <strong>{peliculas.length}</strong> en esta vista)</>
                  )}
                  .
                </>
              ) : (
                <>
                  Se encontraron <strong>{fmt(totalBancoMinHash, 0)}</strong> película(s) en el banco para aplicar MinHash
                  {totalBancoMinHash > peliculas.length ? (
                    <>
                      {" "}
                      (mostrando una muestra de <strong>{peliculas.length}</strong>: la buscada + {peliculasComparadas.length} comparadas)
                    </>
                  ) : (
                    <>
                      {" "}
                      (la buscada + <strong>{peliculasComparadas.length}</strong> comparadas)
                    </>
                  )}
                  .
                </>
              )}
            </span>

            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", fontFamily: "monospace", fontSize: "0.8rem" }}>
              <span
                style={{
                  padding: "3px 10px",
                  borderRadius: "999px",
                  background: "rgba(65, 89, 210, 0.18)",
                  fontWeight: "bold",
                }}
              >
                {esPersonalizado ? "Elementos procesados" : "Películas procesadas"}: {fmt(totalBancoMinHash, 0)}
              </span>
              {totalBancoMinHash > peliculas.length && (
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: "rgba(6, 182, 212, 0.18)",
                    fontWeight: "bold",
                  }}
                >
                  En tabla: {peliculas.length}
                </span>
              )}
            </div>
          </div>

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
                {esPersonalizado ? "Elementos y sus firmas MinHash" : "Película buscada y candidatas evaluadas"}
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
          PASO 3: BANDAS + RESUMEN DE CANDIDATOS DETECTADOS
         ===================================================================== */}
      {paso === 2 && (
        <section className="etapa">
          <p>
            Cada firma de <strong>{totalHashes}</strong> filas se corta en <strong>b = {b}</strong> bandas de <strong>r = {r}</strong> filas.
            Dos películas solo coinciden en una banda si sus <strong>{r} valores son idénticos</strong> a los de{" "}
            <strong>{peliculaBase?.titulo}</strong> (regla <strong>AND</strong>).
          </p>

          {/* Resumen claro de cuántos candidatos se encontraron en las bandas */}
          <div
            style={{
              border: "1px solid rgba(26, 158, 114, 0.45)",
              borderRadius: "14px",
              padding: "12px 14px",
              marginTop: "12px",
              marginBottom: "14px",
              background: "rgba(26, 158, 114, 0.06)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "10px",
              }}
            >
              <strong style={{ fontSize: "0.98rem" }}>
                Resumen de candidatos detectados con «{peliculaBase?.titulo}»:
              </strong>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontFamily: "monospace", fontSize: "0.82rem" }}>
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: "rgba(65, 89, 210, 0.16)",
                    fontWeight: "bold",
                  }}
                >
                  Bandas con acierto: {resumenBandasPaso3.bandasConAcierto.length} / {totalBandasPaso4}
                </span>
                <span
                  style={{
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background:
                      resumenBandasPaso3.candidatos.length > 0
                        ? "rgba(26, 158, 114, 0.22)"
                        : "rgba(214, 66, 66, 0.18)",
                    color: resumenBandasPaso3.candidatos.length > 0 ? "#1a9e72" : "#d64242",
                    fontWeight: "bold",
                  }}
                >
                  Candidatos encontrados: {resumenBandasPaso3.candidatos.length} de {peliculasComparadas.length}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {resumenBandasPaso3.porElemento.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "9px",
                    border: item.esCandidato
                      ? "1.5px solid #1a9e72"
                      : "1px solid rgba(128,128,128,0.3)",
                    background: item.esCandidato ? "rgba(26, 158, 114, 0.14)" : "rgba(255, 255, 255, 0.02)",
                    fontSize: "0.82rem",
                  }}
                >
                  <strong>{item.titulo}</strong>:{" "}
                  {item.esCandidato ? (
                    <span style={{ color: "#1a9e72", fontWeight: "bold" }}>
                      ✓ Candidato ({item.bandasCoincide.length} banda{item.bandasCoincide.length > 1 ? "s" : ""}:{" "}
                      {item.bandasCoincide.map((n) => `B${n}`).join(", ")})
                    </span>
                  ) : (
                    <span style={{ opacity: 0.72 }}>✕ 0 bandas en común (descartado)</span>
                  )}
                </div>
              ))}
            </div>
          </div>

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
          PASO 4: CUBOS Y PUERTA LÓGICA OR (ANIMACIÓN INTERACTIVA)
         ===================================================================== */}
      {paso === 3 && (
        <section className="etapa">
          <p>
            Cada tupla de <strong>{r}</strong> valores cae en un cubo (<em>bucket</em>). Aquí aplicamos la{" "}
            <strong>función lógica OR</strong> entre las <strong>{totalBandasPaso4}</strong> bandas: basta con que{" "}
            <strong>al menos una banda sea verdadera (TRUE)</strong> —es decir, que comparta cubo con{" "}
            <strong>«{peliculaBase?.titulo}»</strong> en esa banda— para que el par pase como <strong>candidato</strong>.
          </p>

          {/* Barra de control interactiva de la animación OR */}
          <div
            role="group"
            aria-label="Control de la animación de cubos y puerta OR"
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
                setAnimandoOr(false);
                setBandaOrIdx((v) => Math.max(0, v - 1));
              }}
              disabled={bandaActualIdx <= 0}
            >
              ← Atrás
            </button>

            <button
              type="button"
              className="principal"
              onClick={() => {
                if (animandoOr) {
                  setAnimandoOr(false);
                } else {
                  if (enElFinalOr) setBandaOrIdx(0);
                  setAnimandoOr(true);
                }
              }}
              disabled={maxBandaOrIdx <= 0}
            >
              {animandoOr ? "❚❚ Pausar" : enElFinalOr ? "↻ Repetir OR" : "▶ Animar OR"}
            </button>

            <button
              type="button"
              onClick={() => {
                setAnimandoOr(false);
                setBandaOrIdx((v) => Math.min(maxBandaOrIdx, v + 1));
              }}
              disabled={enElFinalOr}
            >
              Adelante →
            </button>

            <input
              type="range"
              min={0}
              max={maxBandaOrIdx}
              step={1}
              value={bandaActualIdx}
              onChange={(e) => {
                setAnimandoOr(false);
                setBandaOrIdx(Number(e.target.value));
              }}
              style={{ flex: 1, minWidth: "140px", accentColor: "#1a9e72", cursor: "pointer" }}
              aria-label="Progreso de evaluación de bandas OR"
            />

            <span style={{ fontFamily: "monospace", fontSize: "0.9rem", minWidth: "115px", textAlign: "right" }}>
              Banda {bandasEvaluadasCount} / {totalBandasPaso4}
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

          {/* Esquema visual de la compuerta lógica OR: (B1 OR B2 OR ... OR Bb) => CANDIDATO */}
          <div
            style={{
              border: "1px solid rgba(128,128,128,0.28)",
              borderRadius: "14px",
              padding: "14px",
              marginBottom: "16px",
              background: "rgba(128,128,128,0.03)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "10px",
              }}
            >
              <strong style={{ fontSize: "0.95rem" }}>
                Compuerta lógica OR entre bandas: <code>B₁ ∨ B₂ ∨ … ∨ B{totalBandasPaso4}</code>
              </strong>
              <span
                style={{
                  fontFamily: "monospace",
                  fontSize: "0.82rem",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  background:
                    candidatasAcumuladasPaso4.size > 0
                      ? "rgba(26, 158, 114, 0.2)"
                      : "rgba(128, 128, 128, 0.18)",
                  color: candidatasAcumuladasPaso4.size > 0 ? "#1a9e72" : "inherit",
                  fontWeight: "bold",
                }}
              >
                Resultado OR acumulado:{" "}
                {candidatasAcumuladasPaso4.size > 0
                  ? `TRUE (${candidatasAcumuladasPaso4.size} candidata/s)`
                  : "FALSE (0 candidatas aún)"}
              </span>
            </div>

            {/* Píldoras interactivas de cada banda */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
              {datosBandasPaso4.map((item, idx) => {
                const evaluada = idx <= bandaActualIdx;
                const esActiva = idx === bandaActualIdx;
                const acierto = evaluada && item.hayColisionConBase;

                return (
                  <div key={item.numBanda} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setAnimandoOr(false);
                        setBandaOrIdx(idx);
                      }}
                      title={
                        acierto
                          ? `Banda ${item.numBanda}: TRUE — colisionó con ${item.coincidenciasConBase.join(", ")}`
                          : evaluada
                          ? `Banda ${item.numBanda}: FALSE — sin colisión con la base`
                          : `Banda ${item.numBanda}: pendiente`
                      }
                      style={{
                        padding: "5px 10px",
                        borderRadius: "8px",
                        fontFamily: "monospace",
                        fontSize: "0.82rem",
                        fontWeight: acierto || esActiva ? "bold" : "normal",
                        border: esActiva
                          ? "2px solid #4159d2"
                          : acierto
                          ? "1.5px solid #1a9e72"
                          : "1px solid rgba(128,128,128,0.3)",
                        background: acierto
                          ? "rgba(26, 158, 114, 0.24)"
                          : evaluada
                          ? "rgba(128, 128, 128, 0.10)"
                          : "transparent",
                        color: acierto ? "#1a9e72" : "inherit",
                        opacity: evaluada ? 1 : 0.45,
                        transform: esActiva ? "scale(1.08)" : "scale(1)",
                        transition: "all 0.18s ease",
                      }}
                    >
                      B{item.numBanda}: {acierto ? "TRUE ✓" : evaluada ? "FALSE" : "?"}
                    </button>
                    {idx < datosBandasPaso4.length - 1 && (
                      <span style={{ fontSize: "0.75rem", fontWeight: "bold", opacity: 0.55 }}>OR</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Banner explicativo de la banda que se está inspeccionando */}
            {bandaActivaInfo && (
              <div
                style={{
                  marginTop: "12px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: bandaActivaInfo.hayColisionConBase
                    ? "1px solid rgba(26, 158, 114, 0.55)"
                    : "1px solid rgba(65, 89, 210, 0.35)",
                  background: bandaActivaInfo.hayColisionConBase
                    ? "rgba(26, 158, 114, 0.12)"
                    : "rgba(65, 89, 210, 0.08)",
                  fontSize: "0.88rem",
                }}
              >
                <strong>Inspeccionando Banda {bandaActivaInfo.numBanda}</strong>
                {bandaActivaInfo.claveBase && (
                  <span>
                    {" "}
                    · Cubo de «{peliculaBase?.titulo}»: <code>({bandaActivaInfo.claveBase})</code>
                  </span>
                )}
                <div style={{ marginTop: "4px" }}>
                  {bandaActivaInfo.hayColisionConBase ? (
                    <span style={{ color: "#1a9e72", fontWeight: "bold" }}>
                      ✓ ¡Colisión en el cubo! La entrada B{bandaActivaInfo.numBanda} = TRUE activa el OR y promueve a:{" "}
                      {bandaActivaInfo.coincidenciasConBase.join(", ")}.
                    </span>
                  ) : (
                    <span style={{ opacity: 0.85 }}>
                      ✕ Ningún otro elemento cayó en el mismo cubo que la base en esta banda (B{bandaActivaInfo.numBanda} = FALSE). El OR sigue buscando en las demás bandas.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2 Columnas: Estado acumulado de candidatos (Izquierda) vs Cubos de la banda actual (Derecha) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "16px",
              alignItems: "start",
            }}
          >
            {/* Izquierda: Evaluación OR acumulada elemento por elemento */}
            <div
              style={{
                border: "1px solid rgba(128,128,128,0.28)",
                borderRadius: "14px",
                padding: "12px",
                background: "rgba(128,128,128,0.03)",
              }}
            >
              <h4 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>
                Estado de cada {esPersonalizado ? "elemento" : "película"} (tras {bandasEvaluadasCount} de {totalBandasPaso4} bandas)
              </h4>
              <p className="nota" style={{ fontSize: "0.8rem", marginBottom: "10px" }}>
                Si al menos 1 banda encendida es <strong>TRUE</strong>, el resultado del <strong>OR</strong> es candidato.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {peliculasComparadas.map((p) => {
                  const bandasAcierto = candidatasAcumuladasPaso4.get(p.titulo) || [];
                  const esCandidata = bandasAcierto.length > 0;
                  const aciertoJustoAhora = bandaActivaInfo?.coincidenciasConBase.includes(p.titulo);

                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "10px",
                        border: aciertoJustoAhora
                          ? "2px solid #1a9e72"
                          : esCandidata
                          ? "1px solid rgba(26, 158, 114, 0.45)"
                          : "1px solid rgba(128,128,128,0.28)",
                        background: esCandidata ? "rgba(26, 158, 114, 0.08)" : "rgba(255,255,255,0.02)",
                        transition: "all 0.2s ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                        <strong style={{ fontSize: "0.88rem" }}>{p.titulo}</strong>
                        <span
                          style={{
                            fontFamily: "monospace",
                            fontSize: "0.76rem",
                            padding: "2px 8px",
                            borderRadius: "999px",
                            background: esCandidata ? "rgba(26, 158, 114, 0.22)" : "rgba(128,128,128,0.18)",
                            color: esCandidata ? "#1a9e72" : "inherit",
                            fontWeight: "bold",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {esCandidata ? "OR = TRUE (Candidata)" : "OR = FALSE"}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.78rem", opacity: 0.8, marginTop: "4px" }}>
                        {esCandidata
                          ? `Coincidió en: ${bandasAcierto.map((num) => `Banda ${num}`).join(" ∨ ")}`
                          : "Aún no ha coincidido en ninguna de las bandas evaluadas"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Derecha: Cubos con colisión en la banda actual y resumen */}
            <div
              style={{
                border: "1px solid rgba(128,128,128,0.28)",
                borderRadius: "14px",
                padding: "12px",
                background: "rgba(128,128,128,0.03)",
              }}
            >
              <h4 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>
                Cubos con colisión en Banda {bandaActivaInfo?.numBanda ?? 1}
              </h4>
              <p className="nota" style={{ fontSize: "0.8rem", marginBottom: "10px" }}>
                Dos elementos caen en el mismo cubo solo si sus {r} valores de esta banda son idénticos.
              </p>

              {!bandaActivaInfo || bandaActivaInfo.cubos.length === 0 ? (
                <p className="nota" style={{ fontSize: "0.85rem" }}>
                  No hay cubos compartidos en la Banda {bandaActivaInfo?.numBanda ?? 1}.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {bandaActivaInfo.cubos.map((c, idx) => {
                    const incluyeBase = peliculaBase && (c.peliculas || []).includes(peliculaBase.titulo);
                    return (
                      <div
                        key={idx}
                        style={{
                          padding: "9px 11px",
                          borderRadius: "10px",
                          border: incluyeBase ? "1.5px solid #1a9e72" : "1px solid rgba(128,128,128,0.28)",
                          background: incluyeBase ? "rgba(26, 158, 114, 0.1)" : "transparent",
                          fontSize: "0.84rem",
                        }}
                      >
                        <div style={{ marginBottom: "4px" }}>
                          <strong>Cubo</strong> <code>({(c.clave || []).join(", ")})</code>
                          {incluyeBase && (
                            <span className="insignia-base" style={{ marginLeft: "8px", marginBottom: 0 }}>
                              ★ Incluye base
                            </span>
                          )}
                        </div>
                        <div>{(c.peliculas || []).join(" · ")}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              {cubos_con_colision.length === 0 && (
                <p className="vacio" style={{ marginTop: "10px" }}>
                  Ningún par coincidió en ninguna banda. Prueba con más bandas (b) o menos filas por banda (r).
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          PASO 5: CURVA EN S (IZQUIERDA: DESCARTADAS | DERECHA: ESCOGIDAS)
         ===================================================================== */}
      {paso === 4 && (
        <section className="etapa">
          <p>
            La <strong>Curva en S</strong> <span style={{ fontFamily: "monospace" }}>P(candidata) = 1 − (1 − s<sup>r</sup>)<sup>b</sup></span>{" "}
            divide el resultado en dos lados alrededor del umbral de Jaccard definido en la búsqueda (<strong>{fmt(umbral, 2)}</strong>): a la{" "}
            <strong style={{ color: "#d64242" }}>izquierda quedan las que no pasaron</strong> (<code>s &lt; {fmt(umbral, 2)}</code>) y a la{" "}
            <strong style={{ color: "#1a9e72" }}>derecha quedan las que sí pasaron</strong> (<code>s ≥ {fmt(umbral, 2)}</code>).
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
              aria-label="Curva en S con películas descartadas a la izquierda y escogidas a la derecha"
            >
              {/* Izquierda: Zona de las que NO pasaron (s < umbral) */}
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
                ← NO PASARON (&lt; {fmt(umbral, 2)})
              </text>

              {/* Derecha: Zona de las que SÍ pasaron (s >= umbral) */}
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
                SÍ PASARON (≥ {fmt(umbral, 2)}) →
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

              {/* Única línea divisoria: umbral de Jaccard definido en la búsqueda */}
              <g>
                <line
                  x1={toX(umbral)}
                  y1={padT}
                  x2={toX(umbral)}
                  y2={padT + plotH}
                  stroke="#1a9e72"
                  strokeWidth="2.5"
                  strokeDasharray="5 3"
                />
                <text
                  x={toX(umbral) + 5}
                  y={padT + plotH - 8}
                  fill="#1a9e72"
                  fontSize="10.5"
                  fontWeight="bold"
                >
                  Jaccard = {fmt(umbral, 2)}
                </text>
              </g>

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

              {/* Puntos de todas las películas evaluadas (No pasaron a la izq, Sí pasaron a la der) */}
              {evaluacionesPaso5.map((item, idx) => {
                const sVal = item.jaccardReal;
                const pVal = probCurvaS(sVal, b, r);
                const revelada = sBarrido >= sVal;
                const aceptada = item.aceptada;

                return (
                  <g
                    key={item.id}
                    style={{
                      opacity: revelada ? 1 : 0.45,
                      transition: "opacity 0.25s ease",
                    }}
                  >
                    <circle
                      cx={toX(sVal)}
                      cy={toY(pVal)}
                      r={revelada ? 6 : 4.5}
                      fill={aceptada ? "#1a9e72" : "#d64242"}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={toX(sVal)}
                      y={toY(pVal) - (idx % 3 === 0 ? 10 : idx % 3 === 1 ? 21 : 32)}
                      textAnchor={sVal > 0.78 ? "end" : sVal < 0.18 ? "start" : "middle"}
                      fill={aceptada ? "#1a9e72" : "#d64242"}
                      fontSize="10"
                      fontWeight="bold"
                    >
                      {item.titulo.length > 16 ? `${item.titulo.slice(0, 16)}…` : item.titulo} ({fmt(sVal, 2)})
                    </text>
                  </g>
                );
              })}

              {/* Cabezal móvil sobre la curva */}
              <circle cx={toX(sBarrido)} cy={toY(probActualS)} r="5.5" fill="#06b6d4" stroke="#ffffff" strokeWidth="2" />
            </svg>
          </div>

          {/* Panel en 2 columnas: IZQUIERDA (No pasaron) vs DERECHA (Sí pasaron) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "16px",
              alignItems: "start",
            }}
          >
            {/* COLUMNA IZQUIERDA: NO PASARON (< umbral) */}
            <div
              style={{
                border: "1px solid rgba(214, 66, 66, 0.4)",
                borderRadius: "14px",
                padding: "12px",
                background: "rgba(214, 66, 66, 0.05)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <strong style={{ color: "#d64242", fontSize: "0.98rem" }}>
                  ✕ No pasaron (s &lt; {fmt(umbral, 2)})
                </strong>
                <span
                  style={{
                    fontFamily: "monospace",
                    fontSize: "0.8rem",
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: "rgba(214, 66, 66, 0.18)",
                    color: "#d64242",
                    fontWeight: "bold",
                  }}
                >
                  {peliculasDescartadas.length}
                </span>
              </div>

              {peliculasDescartadas.length === 0 ? (
                <p className="nota" style={{ fontSize: "0.85rem" }}>
                  Todas las películas evaluadas cumplieron el umbral de Jaccard.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {peliculasDescartadas.map((item) => {
                    const evaluada = sBarrido >= item.jaccardReal;
                    return (
                      <div
                        key={item.id}
                        style={{
                          padding: "9px 11px",
                          borderRadius: "10px",
                          border: "1px solid rgba(214, 66, 66, 0.3)",
                          background: "rgba(255, 255, 255, 0.02)",
                          opacity: evaluada ? 1 : 0.55,
                          transition: "opacity 0.25s ease",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "0.9rem" }}>{item.titulo}</strong>
                          <span
                            style={{
                              fontFamily: "monospace",
                              fontSize: "0.8rem",
                              padding: "1px 6px",
                              borderRadius: "6px",
                              background: "rgba(214, 66, 66, 0.18)",
                              color: "#d64242",
                              fontWeight: "bold",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Jaccard {fmt(item.jaccardReal, 3)}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", opacity: 0.78 }}>{item.motivoDescarte}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* COLUMNA DERECHA: SÍ PASARON (>= umbral) */}
            <div
              style={{
                border: "1px solid rgba(26, 158, 114, 0.45)",
                borderRadius: "14px",
                padding: "12px",
                background: "rgba(26, 158, 114, 0.06)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <strong style={{ color: "#1a9e72", fontSize: "0.98rem" }}>
                  ✓ Sí pasaron (s ≥ {fmt(umbral, 2)})
                </strong>
                <span
                  style={{
                    fontFamily: "monospace",
                    fontSize: "0.8rem",
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: "rgba(26, 158, 114, 0.2)",
                    color: "#1a9e72",
                    fontWeight: "bold",
                  }}
                >
                  {peliculasEscogidas.length}
                </span>
              </div>

              {peliculasEscogidas.length === 0 ? (
                <p className="nota" style={{ fontSize: "0.85rem" }}>
                  Ninguna película alcanzó el umbral {fmt(umbral, 2)}. Prueba bajar el umbral de Jaccard.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {peliculasEscogidas.map((item) => {
                    const evaluada = sBarrido >= item.jaccardReal;
                    return (
                      <div
                        key={item.id}
                        style={{
                          padding: "9px 11px",
                          borderRadius: "10px",
                          border: "1px solid rgba(26, 158, 114, 0.38)",
                          background: "rgba(255, 255, 255, 0.02)",
                          opacity: evaluada ? 1 : 0.55,
                          transition: "opacity 0.25s ease",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "0.9rem" }}>{item.titulo}</strong>
                          <span
                            style={{
                              fontFamily: "monospace",
                              fontSize: "0.8rem",
                              padding: "1px 6px",
                              borderRadius: "6px",
                              background: "rgba(26, 158, 114, 0.2)",
                              color: "#1a9e72",
                              fontWeight: "bold",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Jaccard {fmt(item.jaccardReal, 3)}
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", opacity: 0.82 }}>
                          {item.bandasComun.length > 0
                            ? `Coincidió en ${item.bandasComun.length} banda(s) (${item.bandasComun.join(", ")}) y superó el umbral ${fmt(umbral, 2)}`
                            : `Superó el umbral de Jaccard (${fmt(item.jaccardReal, 3)} ≥ ${fmt(umbral, 2)})`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Tiempo total del proceso al final del Paso 5 */}
          {tiempoTexto && (
            <div
              role="status"
              style={{
                marginTop: "1.25rem",
                padding: "12px 16px",
                borderRadius: "12px",
                border: "1px solid rgba(65, 89, 210, 0.38)",
                background: "rgba(65, 89, 210, 0.1)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <span>
                ⏱ <strong>Proceso LSH completado</strong> ({peliculasEscogidas.length} recomendada(s) y {peliculasDescartadas.length} descartada(s))
              </span>
              <span
                style={{
                  fontFamily: "monospace",
                  fontWeight: "bold",
                  fontSize: "0.95rem",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  background: "rgba(65, 89, 210, 0.22)",
                }}
              >
                Tiempo total: {tiempoTexto}
              </span>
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