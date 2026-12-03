// Lógica pura de la interfaz: cálculos y formato, SIN React ni red.
// Está separada de los componentes para poder probarla con `npm test`.

// ---------- Teoría de LSH (las mismas fórmulas que lsh/core.py) ----------

// Valor de s donde la curva en S sube más rápido: (1/b)^(1/r)
export function umbralAprox(b, r) {
  return Math.pow(1 / b, 1 / r);
}

// Probabilidad de que una pareja con Jaccard = s sea candidata: 1 - (1 - s^r)^b
export function probCandidato(s, b, r) {
  return 1 - Math.pow(1 - Math.pow(s, r), b);
}

// Puntos de la curva en S para dibujarla: [{ s, p }, ...]
export function puntosCurva(b, r, cantidad = 101) {
  return Array.from({ length: cantidad }, (_, i) => {
    const s = i / (cantidad - 1);
    return { s, p: probCandidato(s, b, r) };
  });
}

// Calcula la combinación óptima de (b, r, k) para un umbral de Jaccard dado
// y opcionalmente según el tamaño promedio de los textos/items del caso propio.
export function combinacionOptima({ umbral = 0.3, items = null, modo = "catalogo" } = {}) {
  const objetivo = Math.min(0.95, Math.max(0.05, Number(umbral) || 0.3));
  let mejor = { b: 40, r: 3, error: Infinity };

  // Evalúa combinaciones con presupuesto total n = b * r entre 60 y 160 hashes
  for (let r = 1; r <= 12; r += 1) {
    const bIdeal = Math.round(1 / Math.pow(objetivo, r));
    for (let delta = -3; delta <= 3; delta += 1) {
      const b = bIdeal + delta;
      const n = b * r;
      if (b < 2 || n < 60 || n > 160) continue;

      const t = umbralAprox(b, r);
      // Penaliza la distancia al umbral y premia acercarse a n = 120 hashes
      const error = Math.abs(t - objetivo) + Math.abs(n - 120) * 0.0005;
      if (error < mejor.error) {
        mejor = { b, r, error };
      }
    }
  }

  // Cálculo óptimo de k (shingles)
  let k = 3;
  if (modo === "textos" && Array.isArray(items) && items.length > 0) {
    const longitudes = items
      .map((it) => String(it.contenido || "").trim().split(/\s+/).filter(Boolean).length)
      .filter((len) => len > 0);
    const promedioPalabras = longitudes.length > 0
      ? longitudes.reduce((acc, v) => acc + v, 0) / longitudes.length
      : 6;

    if (promedioPalabras < 8) k = 2;
    else if (promedioPalabras <= 25) k = 3;
    else k = 5;
  }

  return {
    b: mejor.b,
    r: mejor.r,
    k,
    umbralReal: umbralAprox(mejor.b, mejor.r),
  };
}

// ---------- Dibujo del Jaccard: dos círculos que se solapan ----------
// Dos círculos del mismo radio (1) con los centros a distancia d. Devuelve el Jaccard del dibujo:
// área del solapamiento / área de la unión. d = 0 -> 1 (idénticos); d >= 2 -> 0 (no se tocan).
export function jaccardDeDosCirculos(d) {
  if (d >= 2) return 0;
  if (d <= 0) return 1;
  const lente = 2 * Math.acos(d / 2) - (d / 2) * Math.sqrt(4 - d * d);
  return lente / (2 * Math.PI - lente);
}

// Operación inversa: a qué distancia (en radios) hay que poner los centros para que el dibujo
// tenga exactamente este Jaccard. El Jaccard baja cuando d sube, así que sirve la bisección.
export function distanciaVenn(jaccard) {
  const j = Math.min(1, Math.max(0, Number(jaccard) || 0));
  let bajo = 0;
  let alto = 2;
  for (let i = 0; i < 40; i += 1) {
    const medio = (bajo + alto) / 2;
    if (jaccardDeDosCirculos(medio) > j) bajo = medio;
    else alto = medio;
  }
  return (bajo + alto) / 2;
}

// ---------- Formato (números con coma decimal, como en el enunciado: 0,25) ----------

export function fmt(valor, decimales = 4) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return "—";
  return new Intl.NumberFormat("es-CO", { maximumFractionDigits: decimales }).format(valor);
}

// fraccion 0.0245 -> "2,5 %"
export function fmtPct(fraccion, decimales = 1) {
  if (fraccion === null || fraccion === undefined || Number.isNaN(fraccion)) return "—";
  return `${fmt(fraccion * 100, decimales)} %`;
}

export function fmtSegundos(segundos) {
  if (segundos === null || segundos === undefined) return "—";
  return segundos < 0.01 ? "menos de 0,01 s" : `${fmt(segundos, 2)} s`;
}

// Acorta títulos largos para usarlos como encabezado de columna
export function nombreCorto(titulo, maximo = 24) {
  const texto = String(titulo);
  return texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1)}…`;
}

export function claveDePareja(a, b) {
  return `${a}-${b}`;
}

// Qué mostrar según de dónde salió una comparación
export function textoOrigenResultado(origen, almacen) {
  if (origen === "guardada") return `Leído de lo que había guardado en ${almacen}, sin recalcular.`;
  if (origen === "en_memoria") return "Ya estaba calculado en el servidor (memoria).";
  return "Calculado ahora mismo.";
}

// ---------- Recomendación automática ----------
export function recomendar(resultados, recallMinimo = 0.9) {
  if (!resultados || resultados.length === 0) return null;
  const bloque = resultados[resultados.length - 1];
  const configs = bloque.configuraciones;
  if (!configs || configs.length === 0) return null;

  const cumplen = configs.filter((c) => c.recall >= recallMinimo);
  const cumple = cumplen.length > 0;
  const elegida = cumple
    ? cumplen.reduce((mejor, c) => (c.candidatas < mejor.candidatas ? c : mejor))
    : configs.reduce((mejor, c) => (c.recall > mejor.recall ? c : mejor));

  const nombre = `(b=${elegida.b}, r=${elegida.r})`;
  const texto = cumple
    ? `Con ${fmt(bloque.n_peliculas, 0)} películas, ${nombre} encontró ${fmt(elegida.parecidas_encontradas, 0)} de ` +
      `${fmt(elegida.parecidas_reales, 0)} parejas parecidas (recall ${fmtPct(elegida.recall, 0)}) revisando solo el ` +
      `${fmt(elegida.pct_de_todas_las_parejas, 2)} % de todas las parejas` +
      (elegida.aceleracion ? `, unas ${fmt(elegida.aceleracion, 1)} veces más rápido que compararlo todo.` : ".")
    : `Ninguna configuración llegó a un recall de ${fmtPct(recallMinimo, 0)}. La mejor fue ${nombre}, con ${fmtPct(elegida.recall, 0)}. ` +
      `Prueba más bandas o menos filas por banda para bajar el umbral de LSH.`;

  return { b: elegida.b, r: elegida.r, cumple, texto };
}

// ---------- Observación sobre el tamaño ----------
export function observarCrecimiento(resultados) {
  if (!resultados || resultados.length < 2) return null;
  const primero = resultados[0];
  const ultimo = resultados[resultados.length - 1];
  const a = primero.configuraciones[0];
  const z = ultimo.configuraciones[0];
  if (!a?.aceleracion || !z?.aceleracion) return null;

  const datos =
    `Con (b=${a.b}, r=${a.r}), LSH fue ${fmt(a.aceleracion, 1)} veces más rápido con ${fmt(primero.n_peliculas, 0)} películas ` +
    `y ${fmt(z.aceleracion, 1)} veces con ${fmt(ultimo.n_peliculas, 0)}. `;
  const explicacion =
    z.aceleracion > a.aceleracion
      ? "Revisar todas las parejas crece con el cuadrado del número de películas, mientras que LSH crece casi en línea recta: por eso la ventaja aumenta con el tamaño."
      : "En estos tamaños la ventaja no creció; con bancos más grandes se espera que sí, porque revisar todas las parejas crece con el cuadrado del número de películas.";
  return datos + explicacion;
}

// ---------- Ayudas para dibujar gráficos SVG ----------

export function crearEscala([d0, d1], [r0, r1]) {
  return (valor) => r0 + ((valor - d0) * (r1 - r0)) / (d1 - d0);
}

export function rutaDeLinea(puntos, escalaX, escalaY) {
  return puntos
    .map((p, i) => `${i === 0 ? "M" : "L"}${escalaX(p.x).toFixed(1)} ${escalaY(p.y).toFixed(1)}`)
    .join(" ");
}