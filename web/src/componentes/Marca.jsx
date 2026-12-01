// Marca del proyecto: el signo (dos círculos y lo que comparten) y el nombre.
// El signo es el mismo dibujo que se usa en cada resultado: lo que se solapa es lo que dos películas tienen en común.

export function Signo({ className = "" }) {
  return (
    <svg className={`signo ${className}`} viewBox="0 0 72 44" aria-hidden="true" focusable="false">
      <circle className="signo-a" cx="28" cy="22" r="16" />
      <circle className="signo-b" cx="44" cy="22" r="16" />
      <path className="signo-lente" d="M36 8.144A16 16 0 0 1 36 35.856A16 16 0 0 1 36 8.144Z" />
    </svg>
  );
}

export default function Marca() {
  return (
    <div className="marca">
      <Signo />
      <div>
        <h1 className="marca-nombre">Doble función</h1>
        <p className="marca-lema">Buscador de películas parecidas con LSH</p>
      </div>
    </div>
  );
}
