import { useState } from "react";
import {
  ETIQUETA_ESTADO,
  estadoTienda,
  fotosDe,
  LARGO_BENEFICIO_CORTO,
  sinPalabraCortada,
} from "../lib/dominio.js";
import { beneficiosGuardados, nombreGuardado } from "../lib/catalogos.js";
import { money } from "../lib/formato.js";
import { Boton, LogoImagen, Modal } from "../ui/index.jsx";
import FotoProducto from "../ui/FotoProducto.jsx";
import SelectorCantidad from "./SelectorCantidad.jsx";

/**
 * Ficha de detalle de un jabón en la tienda. Solo muestra lo que está lleno:
 * un producto cargado a medias se ve corto, nunca con huecos.
 */
export default function Ficha({ producto: p, enlaceAgotado, cantidad, alCambiarCantidad, alAgregar, alCerrar }) {
  const fotos = fotosDe(p);
  const [actual, setActual] = useState(0);
  const estado = estadoTienda(p);

  const datos = [
    // Nombres guardados en el jabón, no los del catálogo de hoy.
    ["Aroma", nombreGuardado(p, "aroma")],
    ["Peso", p.pesoGramos ? `${p.pesoGramos} g` : ""],
    ["Tipo de piel", nombreGuardado(p, "tipoPiel")],
    ["Presentación", nombreGuardado(p, "presentacion")],
  ].filter(([, valor]) => valor);
  const beneficios = beneficiosGuardados(p);
  // Igual que en la tarjeta: lo cortado por el tope de Inventario no termina a media palabra.
  const lema = sinPalabraCortada(p.beneficioCorto, LARGO_BENEFICIO_CORTO);

  return (
    <Modal ancho titulo={p.nombre} alCerrar={alCerrar}>
      <div className="ficha">
        <div className="ficha__galeria">
          <div className="ficha__foto">
            {fotos.length ? (
              // La versión grande se pide recién al abrir la ficha.
              <FotoProducto
                productoId={p.id}
                foto={fotos[actual]}
                alt={`${p.nombre}, foto ${actual + 1} de ${fotos.length}`}
              />
            ) : (
              <LogoImagen variante="monograma" ancho={120} className="pieza__marca-agua" alt="" />
            )}
          </div>
          {fotos.length > 1 && (
            <div className="ficha__miniaturas">
              {fotos.map((foto, i) => (
                <button
                  key={foto}
                  className={`ficha__miniatura ${i === actual ? "activa" : ""}`}
                  onClick={() => setActual(i)}
                  aria-label={`Ver foto ${i + 1}`}
                >
                  <FotoProducto
                    productoId={p.id}
                    foto={foto}
                    version="miniatura"
                    alt=""
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ficha__texto">
          <p>
            <span className="pieza__precio">{money(p.precioVenta)}</span>
            {estado !== "disponible" && (
              <span className={`pieza__estado pieza__estado--${estado} ficha__estado`}>
                {ETIQUETA_ESTADO[estado]}
              </span>
            )}
          </p>

          {lema && <p className="ficha__lema">{lema}</p>}
          {p.descripcion && <p className="ficha__descripcion">{p.descripcion}</p>}

          {beneficios.length > 0 && (
            <ul className="ficha__beneficios">
              {beneficios.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}

          {datos.length > 0 && (
            <dl className="ficha__datos">
              {datos.map(([clave, valor]) => (
                <div key={clave}>
                  <dt>{clave}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          )}

          {p.ingredientes && (
            <section className="ficha__bloque">
              <h3 className="etiqueta">Ingredientes</h3>
              <p>{p.ingredientes}</p>
            </section>
          )}

          {p.modoUso && (
            <section className="ficha__bloque">
              <h3 className="etiqueta">Modo de uso</h3>
              <p>{p.modoUso}</p>
            </section>
          )}

          {estado !== "agotado" && (
            <SelectorCantidad
              producto={p}
              cantidad={cantidad}
              alCambiar={alCambiarCantidad}
              conTotal
              grande
            />
          )}

          {/* Se compra solo por el carrito: WhatsApp directo es para el agotado. */}
          {estado === "agotado" ? (
            enlaceAgotado && (
              <a className="ficha__pedir" href={enlaceAgotado} target="_blank" rel="noreferrer noopener">
                <Boton icono="whatsapp" bloque>
                  Preguntar cuándo vuelve
                </Boton>
              </a>
            )
          ) : (
            <div className="ficha__compra">
              <Boton icono="tienda" bloque onClick={alAgregar}>
                Agregar al carrito
              </Boton>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
