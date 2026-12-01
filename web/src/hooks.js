import { useState } from "react";

// Envuelve una llamada a la API y lleva la cuenta de su estado: cargando, error y datos.
// Uso:  const { datos, error, cargando, ejecutar } = useAccion(api.calcJaccard);
//       <button onClick={() => ejecutar("a, b", "b, c")}>Calcular</button>
export function useAccion(funcion) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  // Devuelve el resultado, o undefined si hubo un error (el mensaje queda en `error`)
  async function ejecutar(...argumentos) {
    setCargando(true);
    setError("");
    try {
      const resultado = await funcion(...argumentos);
      setDatos(resultado);
      return resultado;
    } catch (e) {
      setDatos(null); // no dejar a la vista un resultado viejo junto a un error nuevo
      setError(e.message);
      return undefined;
    } finally {
      setCargando(false);
    }
  }

  return { datos, error, cargando, ejecutar };
}
