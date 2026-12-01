// Mensajes de estado reutilizables. role="status" y role="alert" hacen que los lectores de pantalla los anuncien.

export function Cargando({ texto = "Cargando…" }) {
  return (
    <p className="estado" role="status">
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
