// Cliente de la API de Python. Cada función devuelve el JSON de la respuesta
// o lanza un Error con un mensaje que la interfaz puede mostrar tal cual.

// En desarrollo queda vacío (Vite reenvía /api al puerto 8000). En producción, si la API vive en otro
// dominio, se define VITE_API_URL. El "?." evita fallar fuera de Vite (por ejemplo en las pruebas con Node).
const BASE = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");

// Convierte la respuesta de error de FastAPI en un texto legible
export function mensajeDeError(estado, datos) {
  const detalle = datos?.detail;
  if (typeof detalle === "string") return detalle; // errores nuestros (400, 404)
  if (Array.isArray(detalle)) {
    // errores de formato (422): vienen como lista
    const partes = detalle.map((d) => `${(d.loc || []).slice(1).join(".") || "dato"}: ${d.msg}`);
    return `Hay datos con formato inválido (${partes.join("; ")}).`;
  }
  return `La API respondió con el error ${estado}.`;
}

async function pedir(ruta, { metodo = "GET", cuerpo } = {}) {
  let respuesta;
  try {
    respuesta = await fetch(`${BASE}/api${ruta}`, {
      method: metodo,
      headers: cuerpo ? { "Content-Type": "application/json" } : undefined,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new Error("No se pudo conectar con la API. Comprueba que esté en marcha: uvicorn api.index:app --port 8000");
  }

  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    // la respuesta no traía JSON
  }
  if (!respuesta.ok) throw new Error(mensajeDeError(respuesta.status, datos));
  return datos;
}

// Arma "?a=1&b=2" ignorando los valores vacíos
function consulta(parametros) {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== null && valor !== "") busqueda.set(clave, String(valor));
  }
  const texto = busqueda.toString();
  return texto ? `?${texto}` : "";
}

export const api = {
  info: () => pedir("/info"),
  buscarPeliculas: (q, limite = 8) => pedir(`/peliculas${consulta({ q, limite })}`),
  parecidas: (id, { b, r, umbral, maximo = 10 }) => pedir(`/peliculas/${id}/parecidas${consulta({ b, r, umbral, maximo })}`),
  pasoAPaso: (cuerpo) => pedir("/paso-a-paso", { metodo: "POST", cuerpo }),
  comparar: (cuerpo) => pedir("/comparar", { metodo: "POST", cuerpo }),
  curvaS: (b, r, s) => pedir(`/teoria/curva-s${consulta({ b, r, s })}`),
  calcJaccard: (a, b) => pedir("/calculadora/jaccard", { metodo: "POST", cuerpo: { a, b } }),
  calcShingles: (texto1, texto2, k) => pedir("/calculadora/shingles", { metodo: "POST", cuerpo: { texto1, texto2, k } }),
  calcHiperplanos: (v1, v2) => pedir("/calculadora/hiperplanos", { metodo: "POST", cuerpo: { v1, v2 } }),
};
