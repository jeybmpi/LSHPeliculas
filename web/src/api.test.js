// Pruebas del cliente de la API con un fetch falso (sin servidor).
import test from "node:test";
import assert from "node:assert/strict";
import { api, mensajeDeError } from "./api.js";

function falsoFetch(estado, cuerpo) {
  const llamadas = [];
  globalThis.fetch = async (url, opciones) => {
    llamadas.push({ url, opciones });
    return { ok: estado >= 200 && estado < 300, status: estado, json: async () => { if (cuerpo === undefined) throw new Error("sin json"); return cuerpo; } };
  };
  return llamadas;
}

test("arma la URL con parámetros y omite los vacíos", async () => {
  const llamadas = falsoFetch(200, { peliculas: [] });
  await api.buscarPeliculas("star wars", 8);
  assert.equal(llamadas[0].url, "/api/peliculas?q=star+wars&limite=8");
  await api.buscarPeliculas("", 8);
  assert.equal(llamadas[1].url, "/api/peliculas?limite=8");
});

test("parecidas y curvaS (s=0 no se pierde)", async () => {
  const llamadas = falsoFetch(200, {});
  await api.parecidas(50, { b: 40, r: 3, umbral: 0.3 });
  assert.equal(llamadas[0].url, "/api/peliculas/50/parecidas?b=40&r=3&umbral=0.3&maximo=10");
  await api.curvaS(20, 5, 0);
  assert.equal(llamadas[1].url, "/api/teoria/curva-s?b=20&r=5&s=0");
});

test("POST manda JSON", async () => {
  const llamadas = falsoFetch(200, {});
  await api.calcJaccard("a,b", "b,c");
  assert.equal(llamadas[0].opciones.method, "POST");
  assert.equal(llamadas[0].opciones.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(llamadas[0].opciones.body), { a: "a,b", b: "b,c" });
});

test("errores de la API se vuelven mensajes legibles", async () => {
  falsoFetch(404, { detail: "No existe la película con id 5" });
  await assert.rejects(() => api.parecidas(5, { b: 1, r: 1, umbral: 0.3 }), { message: "No existe la película con id 5" });
  falsoFetch(500, undefined); // sin JSON
  await assert.rejects(() => api.info(), { message: "La API respondió con el error 500." });
});

test("mensajeDeError con errores de formato (422)", () => {
  const texto = mensajeDeError(422, { detail: [{ loc: ["body", "umbral"], msg: "value is not a valid float" }] });
  assert.match(texto, /umbral: value is not a valid float/);
});

test("sin conexión explica cómo arrancar la API", async () => {
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(() => api.info(), /uvicorn api\.index:app/);
});
