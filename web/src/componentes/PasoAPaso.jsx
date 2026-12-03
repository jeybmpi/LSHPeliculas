import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAccion } from "../hooks.js";
import { combinacionOptima, fmt, umbralAprox } from "../logica.js";
import { Cargando, ErrorCaja } from "./Estado.jsx";
import EtapasPasoAPaso from "./Etapas.jsx";

const MINIMO_PROPIO = 2;
const MAXIMO_PROPIO = 8;
const MAX_HASHES = 300;

const CASO_INICIAL = {
  modo: "textos",
  k: 3,
  items: [
    { nombre: "Texto 1", contenido: "la nube permite alquilar recursos por demanda" },
    { nombre: "Texto 2", contenido: "la nube permite rentar recursos por demanda" },
  ],
};

export default function PasoAPaso({ contextoBusqueda }) {
  const [fuente, setFuente] = useState("catalogo");
  const [idsCatalogo, setIdsCatalogo] = useState([]);
  const [peliculaObjetivo, setPeliculaObjetivo] = useState(null);
  const [b, setB] = useState(40);
  const [r, setR] = useState(3);
  const [umbral, setUmbral] = useState(0.3);
  const [notaOptima, setNotaOptima] = useState("");
  const [propio, setPropio] = useState(CASO_INICIAL);
  const [tiempoLocalMs, setTiempoLocalMs] = useState(null);
  const { datos, error, cargando, ejecutar } = useAccion(api.pasoAPaso);

  const bNum = Number(b);
  const rNum = Number(r);
  const totalHashes = bNum * rNum;
  const bValido = Number.isInteger(bNum) && bNum >= 1;
  const rValido = Number.isInteger(rNum) && rNum >= 1;
  const umbralValido = Number(umbral) >= 0.01 && Number(umbral) <= 1;
  const dentroDeLimite = totalHashes >= 1 && totalHashes <= MAX_HASHES;
  const configValida = bValido && rValido && umbralValido && dentroDeLimite;

  async function medirYEjecutar(payload, tiempoExterno = null) {
    const t0 = performance.now();
    const res = await ejecutar(payload);
    const duracion = performance.now() - t0;
    setTiempoLocalMs(tiempoExterno ?? res?.tiempo_ms ?? duracion);
    return res;
  }

  // Carga inicial por defecto si aún no se ha buscado ninguna película
  useEffect(() => {
    if (!contextoBusqueda) {
      medirYEjecutar({ b, r }).then((resultado) => {
        if (resultado?.peliculas) {
          setIdsCatalogo(resultado.peliculas.map((p) => p.id));
        }
      });
    }
  }, []);

  // Sincroniza con la película buscada + parecidas + candidatas extra por debajo del umbral (hasta 8 en total)
  useEffect(() => {
    if (!contextoBusqueda?.pelicula) return;

    async function cargarDesdeBusqueda() {
      const { pelicula, parecidas, tiempoMs } = contextoBusqueda;
      const bActual = contextoBusqueda.b ?? b;
      const rActual = contextoBusqueda.r ?? r;
      const umbralActual = contextoBusqueda.umbral ?? umbral;

      setB(bActual);
      setR(rActual);
      setUmbral(umbralActual);
      setNotaOptima("");
      setPeliculaObjetivo(pelicula);

      // Reservamos hasta 5 cupos para las que pasaron el umbral y dejamos al menos 2-3 para las que no lo pasan
      const maxAceptadas = parecidas.length > 0 ? 5 : 0;
      const ids = [pelicula.id];
      for (const p of parecidas) {
        if (ids.length >= maxAceptadas + 1) break;
        if (!ids.includes(p.id)) {
          ids.push(p.id);
        }
      }

      // Completa hasta 8 películas con otras del catálogo para que aparezcan descartadas (< umbral) en el Paso 5
      if (ids.length < 8) {
        try {
          const extra = await api.buscarPeliculas("", 12);
          for (const p of extra) {
            if (ids.length >= 8) break;
            if (!ids.includes(p.id)) {
              ids.push(p.id);
            }
          }
        } catch {
          // Ignora si falla la consulta auxiliar
        }
      }

      if (ids.length >= 2) {
        setFuente("catalogo");
        setIdsCatalogo(ids);
        await medirYEjecutar({ ids, b: bActual, r: rActual }, tiempoMs ?? null);
      }
    }

    cargarDesdeBusqueda();
  }, [contextoBusqueda]);

  function ejecutarCatalogo(params = { b: bNum, r: rNum }) {
    if (!configValida && params.b === bNum && params.r === rNum) return;
    medirYEjecutar({
      ids: idsCatalogo.length >= 2 ? idsCatalogo : undefined,
      b: Number(params.b),
      r: Number(params.r),
    });
  }

  function ejecutarPropio(params = { b: bNum, r: rNum, k: propio.k }) {
    if (!configValida && params.b === bNum && params.r === rNum) return;
    setPeliculaObjetivo(null);
    medirYEjecutar({
      b: Number(params.b),
      r: Number(params.r),
      personalizado: { modo: propio.modo, k: Number(params.k), items: propio.items },
    });
  }

  function aplicarOptima() {
    const opt = combinacionOptima({
      umbral,
      items: fuente === "propio" ? propio.items : null,
      modo: fuente === "propio" ? propio.modo : "catalogo",
    });

    setB(opt.b);
    setR(opt.r);

    if (fuente === "catalogo") {
      setNotaOptima(
        `Combinación óptima aplicada para umbral ${fmt(umbral, 2)}: b=${opt.b}, r=${opt.r} (${opt.b * opt.r} hashes, t≈${fmt(opt.umbralReal, 2)}).`
      );
      ejecutarCatalogo({ b: opt.b, r: opt.r });
    } else {
      if (propio.modo === "textos") {
        setPropio((prev) => ({ ...prev, k: opt.k }));
      }
      const detalleK =
        propio.modo === "textos"
          ? `, k=${opt.k} palabras/shingle (ajustado a la longitud de tus textos)`
          : "";
      setNotaOptima(
        `Combinación óptima aplicada para umbral ${fmt(umbral, 2)}: b=${opt.b}, r=${opt.r}${detalleK} (${opt.b * opt.r} hashes, t≈${fmt(opt.umbralReal, 2)}).`
      );
      ejecutarPropio({ b: opt.b, r: opt.r, k: opt.k });
    }
  }

  // ----- edición del caso propio -----
  const cambiarItem = (indice, campo, valor) =>
    setPropio({ ...propio, items: propio.items.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)) });
  const agregarItem = () => setPropio({ ...propio, items: [...propio.items, { nombre: "", contenido: "" }] });
  const quitarItem = (indice) => setPropio({ ...propio, items: propio.items.filter((_, i) => i !== indice) });

  return (
    <section aria-labelledby="titulo-paso">
      <h2 id="titulo-paso">Paso a paso</h2>
      <p className="intro">
        Recorre las 5 etapas de LSH para tu búsqueda: de qué conjuntos de usuarios parte, cómo calcula cada firma MinHash, cómo divide en bandas,
        qué cae en cada cubo y qué películas recomienda al final.
      </p>

      <div className="selector-fuente" role="group" aria-label="Con qué datos hacer el paso a paso">
        <button
          type="button"
          aria-pressed={fuente === "catalogo"}
          onClick={() => {
            setFuente("catalogo");
            setNotaOptima("");
          }}
        >
          Película buscada
        </button>
        <button
          type="button"
          aria-pressed={fuente === "propio"}
          onClick={() => {
            setPeliculaObjetivo(null);
            setFuente("propio");
            setNotaOptima("");
          }}
        >
          Mi propio caso
        </button>
      </div>

      {fuente === "catalogo" ? (
        <div className="controles">
          {peliculaObjetivo ? (
            <p className="resumen">
              Mostrando el paso a paso de: <strong>{peliculaObjetivo.titulo}</strong> (junto con {idsCatalogo.length - 1} películas evaluadas)
            </p>
          ) : (
            <p className="nota">
              Mostrando ejemplo por defecto. Busca una película en <strong>Buscar parecidas</strong> para ver su recorrido real aquí.
            </p>
          )}
        </div>
      ) : (
        <div className="controles">
          <div className="fila-campos">
            <label>
              Los datos son
              <select
                value={propio.modo}
                onChange={(e) => {
                  setPropio({ ...propio, modo: e.target.value });
                  setNotaOptima("");
                }}
              >
                <option value="textos">Textos (se vuelven shingles de palabras)</option>
                <option value="conjuntos">Conjuntos (valores separados por comas)</option>
              </select>
            </label>
          </div>
          {propio.items.map((item, i) => (
            <div key={i} className="item-propio">
              <label>
                Nombre
                <input type="text" value={item.nombre} placeholder={`Elemento ${i + 1}`} onChange={(e) => cambiarItem(i, "nombre", e.target.value)} />
              </label>
              <label>
                {propio.modo === "textos" ? "Texto" : "Elementos, separados por comas"}
                <textarea rows="2" value={item.contenido} onChange={(e) => cambiarItem(i, "contenido", e.target.value)} />
              </label>
              <button type="button" onClick={() => quitarItem(i)} disabled={propio.items.length <= MINIMO_PROPIO}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" onClick={agregarItem} disabled={propio.items.length >= MAXIMO_PROPIO}>
            Agregar elemento
          </button>
        </div>
      )}

      <fieldset className="parametros">
        <legend>Configuración de LSH</legend>
        <label>
          Bandas (b)
          <input
            type="number"
            min="1"
            max={MAX_HASHES}
            step="1"
            value={b}
            onChange={(e) => {
              setB(e.target.value === "" ? "" : Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <label>
          Filas por banda (r)
          <input
            type="number"
            min="1"
            max={MAX_HASHES}
            step="1"
            value={r}
            onChange={(e) => {
              setR(e.target.value === "" ? "" : Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        {fuente === "propio" && propio.modo === "textos" && (
          <label>
            Shingles (k)
            <input
              type="number"
              min="1"
              max="10"
              value={propio.k}
              onChange={(e) => {
                setPropio({ ...propio, k: Number(e.target.value) });
                setNotaOptima("");
              }}
            />
          </label>
        )}
        <label>
          Umbral Jaccard
          <input
            type="number"
            min="0.05"
            max="1"
            step="0.05"
            value={umbral}
            onChange={(e) => {
              setUmbral(e.target.value === "" ? "" : Number(e.target.value));
              setNotaOptima("");
            }}
          />
        </label>
        <button
          type="button"
          onClick={aplicarOptima}
          disabled={cargando}
          title="Calcula y ejecuta la combinación óptima para este caso"
        >
          Combinación óptima
        </button>
        <button
          type="button"
          className="principal"
          onClick={() => (fuente === "catalogo" ? ejecutarCatalogo() : ejecutarPropio())}
          disabled={cargando || !configValida}
        >
          Recalcular pasos
        </button>
      </fieldset>

      {!dentroDeLimite && bValido && rValido && (
        <p className="error" role="alert">
          La longitud de la firma (b × r = {totalHashes} hashes) supera el límite máximo permitido de {MAX_HASHES} hashes. Reduce b o r.
        </p>
      )}

      {(!bValido || !rValido) && (
        <p className="error" role="alert">
          Bandas (b) y filas por banda (r) deben ser números enteros mayores o iguales a 1.
        </p>
      )}

      {notaOptima && (
        <p className="nota" style={{ color: "#1a9e72", fontWeight: "bold" }}>
          {notaOptima}
        </p>
      )}

      <p className="nota">
        Se usan {configValida ? totalHashes : "…"} funciones hash (b × r)
        {fuente === "propio" && propio.modo === "textos" ? ` con shingles k=${propio.k}` : ""}
        {configValida ? ` · punto de inflexión de la Curva en S: t≈${fmt(umbralAprox(bNum, rNum), 2)}.` : "."}
      </p>

      {cargando && <Cargando texto="Calculando el paso a paso…" />}
      <ErrorCaja mensaje={error} />
      {datos && !cargando && (
        <EtapasPasoAPaso
          resultado={datos}
          peliculaObjetivo={fuente === "catalogo" ? peliculaObjetivo : null}
          umbral={umbral}
          tiempoMs={tiempoLocalMs}
        />
      )}
    </section>
  );
}