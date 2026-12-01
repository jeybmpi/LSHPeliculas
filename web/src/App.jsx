import { useEffect, useState } from "react";
import { api } from "./api.js";
import Buscar from "./componentes/Buscar.jsx";
import Calculadora from "./componentes/Calculadora.jsx";
import Comparacion from "./componentes/Comparacion.jsx";
import PasoAPaso from "./componentes/PasoAPaso.jsx";

const PESTANAS = [
  { id: "buscar", titulo: "Buscar parecidas", Componente: Buscar },
  { id: "paso", titulo: "Paso a paso", Componente: PasoAPaso },
  { id: "comparar", titulo: "Comparación", Componente: Comparacion },
  { id: "calculadora", titulo: "Calculadora", Componente: Calculadora },
];

export default function App() {
  const [activa, setActiva] = useState("buscar");
  const [info, setInfo] = useState(null);
  const [errorInfo, setErrorInfo] = useState("");

  // Datos generales de la API: de dónde vienen las películas y dónde se guardan los resultados
  useEffect(() => {
    api.info().then(setInfo).catch((e) => setErrorInfo(e.message));
  }, []);

  const sonDatosInventados = info?.origen_datos?.toLowerCase().includes("sint");

  return (
    <div className="aplicacion">
      <header className="cabecera">
        <h1>Buscador de películas parecidas con LSH</h1>
        <p className="intro">
          Encuentra películas que les gustan a los mismos usuarios sin compararlas todas entre sí, con minhash y bandas (Jaccard).
        </p>
        {info && (
          <p className="nota">
            Datos: {info.origen_datos}. Películas: {info.n_peliculas}. Resultados guardados en: {info.almacen}.
          </p>
        )}
        {sonDatosInventados && (
          <p className="aviso">
            La API no encontró MovieLens y está usando datos inventados. Pon u.data y u.item en data/ml-100k/ y reinicia la API.
          </p>
        )}
        {errorInfo && (
          <p className="error" role="alert">
            {errorInfo}
          </p>
        )}
      </header>

      <div className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            id={`pestana-${p.id}`}
            aria-selected={activa === p.id}
            aria-controls={`panel-${p.id}`}
            onClick={() => setActiva(p.id)}
          >
            {p.titulo}
          </button>
        ))}
      </div>

      {/* Todos los paneles quedan montados y solo se oculta el inactivo: así no se pierde lo que ya se calculó al cambiar de pestaña */}
      <main>
        {PESTANAS.map(({ id, Componente }) => (
          <div key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`pestana-${id}`} hidden={activa !== id}>
            <Componente />
          </div>
        ))}
      </main>

      <footer className="pie">
        <p className="nota">
          Datos: MovieLens 100K, F. Maxwell Harper y Joseph A. Konstan (2015), The MovieLens Datasets: History and Context, ACM TiiS 5(4), 19.
          https://doi.org/10.1145/2827872. El Grupo GroupLens de la Universidad de Minnesota no avala este proyecto.
        </p>
      </footer>
    </div>
  );
}
