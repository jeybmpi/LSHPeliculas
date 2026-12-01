import { distanciaVenn } from "../logica.js";

// Un Jaccard dibujado: dos círculos del mismo tamaño cuyo solapamiento, dividido entre el área total que ocupan,
// es exactamente ese Jaccard. A la izquierda va la película elegida y a la derecha la parecida.
// Ojo: los círculos son siempre iguales; el dibujo cuenta solo cuánto se parecen, no cuántos usuarios tiene cada una.
const R = 13; // radio en unidades del viewBox
const ANCHO = 64;
const ALTO = 30;

export default function Venn({ jaccard }) {
  const d = distanciaVenn(jaccard) * R; // distancia entre centros
  const cx = ANCHO / 2;
  const cy = ALTO / 2;
  const h = Math.sqrt(Math.max(0, R * R - (d / 2) * (d / 2))); // mitad de la altura del solapamiento
  const hayLente = d < 2 * R - 0.05;

  return (
    <svg className="venn" viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true" focusable="false">
      <circle className="venn-a" cx={cx - d / 2} cy={cy} r={R} />
      <circle className="venn-b" cx={cx + d / 2} cy={cy} r={R} />
      {hayLente && (
        <path className="venn-lente" d={`M${cx} ${cy - h}A${R} ${R} 0 0 1 ${cx} ${cy + h}A${R} ${R} 0 0 1 ${cx} ${cy - h}Z`} />
      )}
    </svg>
  );
}
