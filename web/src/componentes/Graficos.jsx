import { crearEscala, fmt, rutaDeLinea } from "../logica.js";

// Gráficos dibujados a mano en SVG (sin librerías). Los colores salen de variables CSS (--serie-1...),
// y cada serie usa además un trazo distinto, para que no dependan solo del color.
const TRAZOS = ["", "8 4", "2 4", "10 3 2 3"];
const NUMERO_DE_SERIES = 4;
const claseSerie = (i) => `serie-${(i % NUMERO_DE_SERIES) + 1}`;

// Muestra de la línea de una serie (para las leyendas)
function MuestraLinea({ indice }) {
  return (
    <svg width="36" height="10" aria-hidden="true" className={claseSerie(indice)}>
      <line x1="0" y1="5" x2="36" y2="5" className="linea-serie" strokeDasharray={TRAZOS[indice % NUMERO_DE_SERIES]} />
    </svg>
  );
}

// ---------------------------------------------------------------------------------------------
// Curva en S: probabilidad de que una pareja con Jaccard s sea candidata.
//   curvas:         [{ etiqueta, puntos: [{ s, p }], umbral }]
//   umbralObjetivo: (opcional) Jaccard mínimo buscado; se dibuja como línea vertical
//   punto:          (opcional) { s, p } para marcar un valor concreto
// ---------------------------------------------------------------------------------------------
export function CurvaS({ curvas, umbralObjetivo, punto, descripcion }) {
  const ancho = 640;
  const alto = 340;
  const margen = { izq: 52, der: 24, arriba: 30, abajo: 46 };
  const x = crearEscala([0, 1], [margen.izq, ancho - margen.der]);
  const y = crearEscala([0, 1], [alto - margen.abajo, margen.arriba]); // el eje y del SVG crece hacia abajo
  const marcas = [0, 0.2, 0.4, 0.6, 0.8, 1];

  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={descripcion || "Curva en S de la probabilidad de ser candidata"}>
        {/* cuadrícula y números de los ejes */}
        {marcas.map((m) => (
          <g key={m}>
            <line x1={x(m)} x2={x(m)} y1={y(0)} y2={y(1)} className="rejilla" />
            <line x1={x(0)} x2={x(1)} y1={y(m)} y2={y(m)} className="rejilla" />
            <text x={x(m)} y={y(0) + 18} textAnchor="middle" className="texto-eje">
              {fmt(m, 1)}
            </text>
            <text x={x(0) - 8} y={y(m) + 4} textAnchor="end" className="texto-eje">
              {fmt(m, 1)}
            </text>
          </g>
        ))}
        <text x={(x(0) + x(1)) / 2} y={alto - 6} textAnchor="middle" className="texto-eje">
          Jaccard real de la pareja (s)
        </text>
        <text transform={`translate(14 ${(y(0) + y(1)) / 2}) rotate(-90)`} textAnchor="middle" className="texto-eje">
          Probabilidad de ser candidata
        </text>

        {/* línea vertical del Jaccard mínimo / umbral */}
        {umbralObjetivo !== undefined && umbralObjetivo !== null && (
          <g>
            <line x1={x(umbralObjetivo)} x2={x(umbralObjetivo)} y1={y(0)} y2={y(1)} className="linea-objetivo" />
            <text
              x={umbralObjetivo > 0.72 ? x(umbralObjetivo) - 6 : x(umbralObjetivo) + 6}
              y={y(1) - 8}
              textAnchor={umbralObjetivo > 0.72 ? "end" : "start"}
              className="texto-eje"
            >
              Umbral Jaccard: {fmt(umbralObjetivo, 3)}
            </text>
          </g>
        )}

        {/* una curva por configuración, con una marca sobre el eje horizontal en su umbral aproximado */}
        {curvas.map((c, i) => (
          <g key={c.etiqueta} className={claseSerie(i)}>
            <path
              d={rutaDeLinea(c.puntos.map((q) => ({ x: q.s, y: q.p })), x, y)}
              className="linea-serie"
              strokeDasharray={TRAZOS[i % NUMERO_DE_SERIES]}
              fill="none"
            />
            {c.umbral !== undefined && <line x1={x(c.umbral)} x2={x(c.umbral)} y1={y(0)} y2={y(0) - 12} className="marca-umbral" />}
          </g>
        ))}

        {/* punto consultado (por ejemplo, P para s = 0,8) */}
        {punto && (
          <g>
            <circle cx={x(punto.s)} cy={y(punto.p)} r="5" className="punto-consulta" />
            <text
              x={punto.s < 0.22 ? x(punto.s) + 8 : x(punto.s) - 8}
              y={punto.p > 0.88 ? y(punto.p) + 17 : y(punto.p) - 10}
              textAnchor={punto.s < 0.22 ? "start" : "end"}
              className="texto-eje"
            >
              {fmt(punto.p, 5)}
            </text>
          </g>
        )}
      </svg>
      <figcaption>
        <ul className="leyenda">
          {curvas.map((c, i) => (
            <li key={c.etiqueta}>
              <MuestraLinea indice={i} />
              <span>
                {c.etiqueta}
                {c.umbral !== undefined && <span className="nota"> (umbral ≈ {fmt(c.umbral, 3)})</span>}
              </span>
            </li>
          ))}
        </ul>
        <p className="nota">La línea vertical marca el umbral de Jaccard donde la curva sube más rápido.</p>
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------------------------------------
// Barras agrupadas: cuántas veces más rápido es LSH que revisar todas las parejas.
//   resultados: la lista `resultados` que devuelve /api/comparar (un bloque por tamaño de banco)
// ---------------------------------------------------------------------------------------------
export function BarrasAceleracion({ resultados }) {
  const ancho = 640;
  const alto = 320;
  const margen = { izq: 52, der: 16, arriba: 24, abajo: 46 };

  const configuraciones = resultados[0]?.configuraciones ?? [];
  const maximo = Math.max(1, ...resultados.flatMap((bloque) => bloque.configuraciones.map((c) => c.aceleracion || 0)));
  const y = crearEscala([0, maximo], [alto - margen.abajo, margen.arriba]);

  const anchoGrupo = (ancho - margen.izq - margen.der) / resultados.length;
  const anchoBarra = Math.min(40, (anchoGrupo * 0.8) / Math.max(1, configuraciones.length));
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maximo);

  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label="Aceleración de LSH frente a revisar todas las parejas, por tamaño del banco">
        {marcas.map((m) => (
          <g key={m}>
            <line x1={margen.izq} x2={ancho - margen.der} y1={y(m)} y2={y(m)} className="rejilla" />
            <text x={margen.izq - 8} y={y(m) + 4} textAnchor="end" className="texto-eje">
              {fmt(m, 0)}×
            </text>
          </g>
        ))}
        {resultados.map((bloque, g) => {
          const inicioGrupo = margen.izq + g * anchoGrupo + (anchoGrupo - anchoBarra * bloque.configuraciones.length) / 2;
          return (
            <g key={bloque.n_peliculas}>
              {bloque.configuraciones.map((c, i) => {
                const valor = c.aceleracion || 0;
                const xBarra = inicioGrupo + i * anchoBarra;
                return (
                  <g key={`${c.b}-${c.r}`} className={claseSerie(i)}>
                    <rect x={xBarra + 2} y={y(valor)} width={anchoBarra - 4} height={y(0) - y(valor)} className="barra-serie" />
                    <text x={xBarra + anchoBarra / 2} y={y(valor) - 5} textAnchor="middle" className="texto-eje">
                      {c.aceleracion ? `${fmt(c.aceleracion, 1)}×` : "—"}
                    </text>
                  </g>
                );
              })}
              <text x={margen.izq + g * anchoGrupo + anchoGrupo / 2} y={alto - margen.abajo + 18} textAnchor="middle" className="texto-eje">
                {fmt(bloque.n_peliculas, 0)} películas
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <ul className="leyenda">
          {configuraciones.map((c, i) => (
            <li key={`${c.b}-${c.r}`}>
              <span className={`cuadro-serie ${claseSerie(i)}`} aria-hidden="true" />
              <span>
                b={c.b}, r={c.r}
              </span>
            </li>
          ))}
        </ul>
        <p className="nota">Cada barra dice cuántas veces menos tardó LSH (firmas, cubos y verificación) que comparar todas las parejas.</p>
      </figcaption>
    </figure>
  );
}