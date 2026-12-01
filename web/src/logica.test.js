// Pruebas de la lógica pura. Se ejecutan con: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  umbralAprox, probCandidato, puntosCurva, fmt, fmtPct, fmtSegundos, nombreCorto,
  recomendar, crearEscala, rutaDeLinea, textoOrigenResultado, observarCrecimiento,
  jaccardDeDosCirculos, distanciaVenn,
} from "./logica.js";

test("B3 del enunciado: b=20, r=5 -> umbral ≈ 0,549 y P(0,8) = 0,99964", () => {
  assert.ok(Math.abs(umbralAprox(20, 5) - 0.549) < 0.001);
  assert.ok(Math.abs(probCandidato(0.8, 20, 5) - 0.99964) < 0.00001);
});

test("la curva en S vale 0 en s=0 y 1 en s=1, y sube", () => {
  const puntos = puntosCurva(20, 5);
  assert.equal(puntos.length, 101);
  assert.equal(puntos[0].p, 0);
  assert.equal(puntos[100].p, 1);
  assert.ok(puntos[30].p < puntos[60].p);
});

test("formato con coma decimal y punto de miles", () => {
  assert.equal(fmt(0.25), "0,25");
  assert.equal(fmt(0.99964, 5), "0,99964");
  assert.equal(fmt(339076, 0), "339.076");
  assert.equal(fmt(null), "—");
  assert.equal(fmt(NaN), "—");
  assert.equal(fmtPct(0.0245, 1), "2,5 %");
  assert.equal(fmtPct(0.98, 0), "98 %");
  assert.equal(fmtSegundos(0.004), "menos de 0,01 s");
  assert.equal(fmtSegundos(2.345), "2,35 s");
});

test("nombreCorto acorta solo lo largo", () => {
  assert.equal(nombreCorto("Star Wars (1977)"), "Star Wars (1977)");
  assert.equal(nombreCorto("Una película con un título larguísimo", 10), "Una pelíc…");
});

test("textoOrigenResultado", () => {
  assert.match(textoOrigenResultado("guardada", "supabase"), /supabase/);
  assert.match(textoOrigenResultado("en_memoria", "memoria"), /memoria/);
  assert.match(textoOrigenResultado("calculada", "memoria"), /ahora/);
});

const cfg = (b, r, candidatas, recall, extra = {}) => ({
  b, r, candidatas, recall, parecidas_encontradas: Math.round(recall * 100), parecidas_reales: 100,
  pct_de_todas_las_parejas: candidatas / 100, aceleracion: 10, ...extra,
});

test("recomendar: entre las que cumplen recall, la de menos candidatas", () => {
  const resultados = [
    { n_peliculas: 100, configuraciones: [cfg(20, 5, 5, 0.1)] },
    { n_peliculas: 824, configuraciones: [cfg(20, 5, 300, 0.3), cfg(25, 4, 1300, 0.55), cfg(40, 3, 7800, 0.97), cfg(50, 2, 90000, 1.0)] },
  ];
  const r = recomendar(resultados);
  assert.equal(r.cumple, true);
  assert.deepEqual([r.b, r.r], [40, 3]); // 40x3 cumple recall y propone menos candidatas que 50x2
  assert.match(r.texto, /\(b=40, r=3\)/);
  assert.match(r.texto, /824/);
});

test("recomendar: si ninguna llega al recall, la de mayor recall y lo dice", () => {
  const resultados = [{ n_peliculas: 50, configuraciones: [cfg(20, 5, 10, 0.2), cfg(25, 4, 30, 0.5)] }];
  const r = recomendar(resultados);
  assert.equal(r.cumple, false);
  assert.deepEqual([r.b, r.r], [25, 4]);
  assert.match(r.texto, /Ninguna configuración/);
});

test("recomendar: sin datos devuelve null", () => {
  assert.equal(recomendar([]), null);
  assert.equal(recomendar(null), null);
  assert.equal(recomendar([{ n_peliculas: 1, configuraciones: [] }]), null);
});

test("escala y ruta de gráficos", () => {
  const x = crearEscala([0, 1], [10, 110]);
  const y = crearEscala([0, 1], [100, 0]); // el eje y del SVG crece hacia abajo
  assert.equal(x(0.5), 60);
  assert.equal(y(1), 0);
  assert.equal(rutaDeLinea([{ x: 0, y: 0 }, { x: 1, y: 1 }], x, y), "M10.0 100.0 L110.0 0.0");
});

test("observarCrecimiento: dice si la ventaja creció o no", () => {
  const bloque = (n, aceleracion) => ({ n_peliculas: n, configuraciones: [{ b: 20, r: 5, aceleracion }] });
  const crece = observarCrecimiento([bloque(200, 4.5), bloque(824, 21)]);
  assert.match(crece, /4,5 veces más rápido con 200 películas/);
  assert.match(crece, /21 veces con 824/);
  assert.match(crece, /la ventaja aumenta/);
  assert.match(observarCrecimiento([bloque(200, 9), bloque(824, 5)]), /no creció/);
  assert.equal(observarCrecimiento([bloque(200, 9)]), null); // con un solo tamaño no hay nada que comparar
  assert.equal(observarCrecimiento([bloque(200, null), bloque(824, 5)]), null);
});

test("dibujo del Jaccard: círculos idénticos valen 1 y círculos que no se tocan valen 0", () => {
  assert.equal(jaccardDeDosCirculos(0), 1);
  assert.equal(jaccardDeDosCirculos(2), 0);
  assert.ok(Math.abs(distanciaVenn(1)) < 1e-6);
  assert.ok(Math.abs(distanciaVenn(0) - 2) < 1e-6);
});

test("dibujo del Jaccard: la distancia calculada reproduce el Jaccard pedido", () => {
  for (const j of [0.05, 0.25, 0.3, 0.5, 0.8]) {
    assert.ok(Math.abs(jaccardDeDosCirculos(distanciaVenn(j)) - j) < 1e-6);
  }
});

test("dibujo del Jaccard: a más Jaccard, los círculos están más juntos; valores raros no rompen", () => {
  assert.ok(distanciaVenn(0.6) < distanciaVenn(0.2));
  assert.equal(distanciaVenn(-1), distanciaVenn(0));
  assert.equal(distanciaVenn(7), distanciaVenn(1));
  assert.equal(distanciaVenn(undefined), distanciaVenn(0));
});
