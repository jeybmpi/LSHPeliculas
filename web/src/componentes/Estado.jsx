// Mensajes de estado reutilizables. role="status" y role="alert" hacen que los lectores de pantalla los anuncien.

export function Cargando({ texto = "Cargando…" }) {
  return (
    <p className="estado" role="status">
      <svg className="cargando-signo" viewBox="0 0 72 44" aria-hidden="true" focusable="false">
        <circle className="signo-a" cx="28" cy="22" r="16" />
        <circle className="signo-b" cx="44" cy="22" r="16" />
      </svg>
      {texto}
    </p>
  );
}

export function ErrorCaja({ mensaje }) {
  if (!mensaje) return null;
  return (
    <p className="error" role="alert">
      {mensaje}
    </p>
  );
}
