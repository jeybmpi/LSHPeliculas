import { useEffect, useState } from "react";
import { api } from "../api.js";
import { fmt } from "../logica.js";

// Cuadro de búsqueda de películas por título. Al elegir una, llama a onElegir(pelicula).
// excluirIds: películas que no deben aparecer (por ejemplo, las que ya están elegidas).
export default function SelectorPeliculas({ onElegir, excluirIds = [], etiqueta = "Buscar película por título" }) {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");

  // Busca 300 ms después de que la persona deja de escribir, para no llamar a la API en cada tecla.
  useEffect(() => {
    if (texto.trim().length < 2) {
      setResultado(null);
      setError("");
      return;
    }
    let vigente = true; // evita mostrar una respuesta vieja si ya se escribió otra cosa
    const espera = setTimeout(async () => {
      try {
        const respuesta = await api.buscarPeliculas(texto, 8);
        if (vigente) {
          setResultado(respuesta);
          setError("");
        }
      } catch (e) {
        if (vigente) setError(e.message);
      }
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [texto]);

  const peliculas = (resultado?.peliculas ?? []).filter((p) => !excluirIds.includes(p.id));

  function elegir(pelicula) {
    onElegir(pelicula);
    setTexto("");
    setResultado(null);
  }

  return (
    <div className="selector">
      <label>
        {etiqueta}
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Por ejemplo: star wars"
          autoComplete="off"
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {resultado && peliculas.length === 0 && !error && (
        <p className="nota">No hay películas con ese título en el catálogo.</p>
      )}
      {peliculas.length > 0 && (
        <ul className="lista-opciones">
          {peliculas.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => elegir(p)}>
                <span>{p.titulo}</span>
                <span className="nota">{fmt(p.n_usuarios, 0)} usuarios</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
