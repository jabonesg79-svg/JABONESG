import { LARGOS_COTIZACION, MAX_CANTIDAD_EVENTO, PRESENTACIONES_EVENTO } from "../lib/dominio.js";
import { money } from "../lib/formato.js";
import { Icono, LogoImagen } from "../ui/index.jsx";
import FotoProducto from "../ui/FotoProducto.jsx";

/* Pasos 4 a 6 del recorrido de eventos: presentación, cantidad y fecha, y
   resumen con el envío. El estado vive en RecorridoEvento; aquí solo se pinta. */

/** Foto de un diseño en una tarjeta: la miniatura guardada o la de una foto. */
function FotoDiseno({ diseno, indice = 0 }) {
  const foto = diseno?.fotos?.[indice];
  if (indice === 0 && diseno?.miniatura) return <img src={diseno.miniatura} alt="" loading="lazy" />;
  if (foto) {
    return <FotoProducto productoId={diseno.id} coleccion="disenos" foto={foto} version="miniatura" alt="" loading="lazy" />;
  }
  return <LogoImagen variante="monograma" ancho={72} className="opcion__marca-agua" alt="" />;
}

/* ---------- Paso 4: presentación ---------- */

export function PasoPresentacion({ diseno, desdePorPresentacion, elegida, alElegir, etiqueta, alCambiarEtiqueta, evento }) {
  return (
    <>
      <h3 className="recorrido__titulo">¿Cómo lo quieres?</h3>
      <div className="recorrido__rejilla recorrido__rejilla--dos">
        {PRESENTACIONES_EVENTO.map((p, i) => {
          const desde = desdePorPresentacion[p.id];
          const fotos = diseno?.fotos?.length || 0;
          return (
            <button
              key={p.id}
              className={`opcion ${elegida === p.id ? "opcion--elegida" : ""}`}
              aria-pressed={elegida === p.id}
              onClick={() => alElegir(p.id)}
            >
              <div className="opcion__foto">
                {/* Empacado usa la segunda foto del diseño si la tiene. */}
                <FotoDiseno diseno={diseno} indice={i === 1 && fotos > 1 ? 1 : 0} />
                <span className="opcion__icono" aria-hidden="true">
                  <Icono nombre={p.id === "empacado" ? "regalo" : "gota"} tam={18} />
                </span>
              </div>
              <span className="opcion__nombre">{p.texto}</span>
              <span className="opcion__precio">{desde > 0 ? `desde ${money(desde)} c/u` : "precio a cotizar"}</span>
            </button>
          );
        })}
      </div>

      {elegida === "empacado" && (
        <div className="recorrido__etiqueta">
          <label className="recorrido__idea">
            <span className="campo__etiqueta">Texto de la etiqueta</span>
            <input
              className="recorrido__entrada"
              maxLength={LARGOS_COTIZACION.etiqueta}
              value={etiqueta}
              onChange={(e) => alCambiarEtiqueta(e.target.value)}
              placeholder="Ej.: Gracias por acompañarnos · Emilia"
            />
            <span className="recorrido__nota recorrido__nota--suave">
              Si aún no lo tienes, déjalo vacío y lo definimos juntos.
              <span className="recorrido__largo">
                {etiqueta.length}/{LARGOS_COTIZACION.etiqueta}
              </span>
            </span>
          </label>

          <div className="etiqueta-vista" aria-label="Vista previa de la etiqueta">
            <span className="etiqueta-vista__ojal" aria-hidden="true" />
            <span className="etiqueta-vista__texto">{etiqueta.trim() || "Tu texto aquí"}</span>
            <span className="etiqueta-vista__evento">{evento}</span>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- Paso 5: cantidad y fecha ---------- */

export function PasoCantidadFecha({
  cantidad,
  minimo,
  atajos,
  alCambiarCantidad,
  precioUnitario,
  total,
  siguienteTramo,
  fecha,
  alCambiarFecha,
  fechaMinima,
  avisoFecha,
  errorFecha,
  anticipo,
  textoCondiciones,
}) {
  const fijar = (n) => alCambiarCantidad(Math.min(MAX_CANTIDAD_EVENTO, Math.max(minimo, Math.floor(Number(n) || 0))));

  return (
    <>
      <h3 className="recorrido__titulo">Cantidad y fecha</h3>

      <section className="recorrido__bloque" aria-label="Cantidad">
        <h4 className="etiqueta">Cantidad</h4>
        <div className="cuantos">
          <button
            type="button"
            className="cuantos__boton"
            onClick={() => fijar(cantidad - 1)}
            disabled={cantidad <= minimo}
            aria-label="Una unidad menos"
          >
            <Icono nombre="menos" tam={20} grosor={2} />
          </button>
          <input
            className="cuantos__valor"
            type="number"
            inputMode="numeric"
            min={minimo}
            max={MAX_CANTIDAD_EVENTO}
            value={cantidad}
            onChange={(e) => alCambiarCantidad(e.target.value === "" ? "" : Math.floor(Number(e.target.value)))}
            onBlur={(e) => fijar(e.target.value)}
            aria-label="Cantidad de recordatorios"
          />
          <button
            type="button"
            className="cuantos__boton"
            onClick={() => fijar((Number(cantidad) || 0) + 1)}
            disabled={cantidad >= MAX_CANTIDAD_EVENTO}
            aria-label="Una unidad más"
          >
            <Icono nombre="mas" tam={20} grosor={2} />
          </button>
        </div>
        {atajos.length > 0 && (
          <div className="aromas cuantos__atajos" role="group" aria-label="Cantidades rápidas">
            {atajos.map((n) => (
              <button
                key={n}
                type="button"
                className={`chip ${Number(cantidad) === n ? "activo" : ""}`}
                onClick={() => fijar(n)}
              >
                {n}
              </button>
            ))}
          </div>
        )}
        {minimo > 1 && <p className="recorrido__ayuda">Pedido mínimo: {minimo} unidades.</p>}

        <div className="precio-evento">
          {precioUnitario > 0 ? (
            <>
              <p className="precio-evento__linea">
                {cantidad} × {money(precioUnitario)} c/u
              </p>
              <p className="precio-evento__total">
                Total estimado <strong>{money(total)}</strong>
              </p>
              {siguienteTramo && (
                <p className="precio-evento__tramo">
                  <Icono nombre="estrella" tam={14} /> Desde {siguienteTramo.desde} unidades pagas{" "}
                  {money(siguienteTramo.precio)} c/u
                </p>
              )}
            </>
          ) : (
            <p className="precio-evento__total">El precio lo cotizamos contigo por WhatsApp.</p>
          )}
        </div>
      </section>

      <section className="recorrido__bloque" aria-label="Fecha del evento">
        <label className="recorrido__idea">
          <span className="campo__etiqueta">Fecha del evento</span>
          <input
            className="recorrido__entrada"
            type="date"
            min={fechaMinima}
            value={fecha}
            onChange={(e) => alCambiarFecha(e.target.value)}
          />
        </label>
        {errorFecha && <p className="recorrido__alerta recorrido__alerta--error">{errorFecha}</p>}
        {!errorFecha && avisoFecha && <p className="recorrido__alerta">{avisoFecha}</p>}
      </section>

      <CondicionesPago anticipo={anticipo} texto={textoCondiciones} />
    </>
  );
}

/** Anticipo destacado desde el umbral; si no, el texto para pedidos pequeños. */
export function CondicionesPago({ anticipo, texto }) {
  return anticipo.aplica ? (
    <div className="anticipo" role="note">
      <Icono nombre="alerta" tam={18} grosor={2} />
      <p>{texto}</p>
    </div>
  ) : (
    <p className="recorrido__ayuda recorrido__pago">{texto}</p>
  );
}

/* ---------- Paso 6: resumen y envío ---------- */

export function PasoResumen({ diseno, filas, anticipo, textoCondiciones, datos, alCambiarDatos, errores, error, alEnviar }) {
  const cambiar = (clave) => (e) => alCambiarDatos({ ...datos, [clave]: e.target.value });
  return (
    <>
      <h3 className="recorrido__titulo">Revisa y envía</h3>

      <div className="resumen-evento">
        <div className="resumen-evento__foto">
          <FotoDiseno diseno={diseno} />
        </div>
        <dl className="resumen-evento__datos">
          {filas.map(([clave, valor, destacado]) => (
            <div key={clave} className={destacado ? "destacado" : undefined}>
              <dt>{clave}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
      </div>

      <CondicionesPago anticipo={anticipo} texto={textoCondiciones} />

      <form id="form-cotizacion" className="recorrido__datos" onSubmit={alEnviar} noValidate>
        <label className="recorrido__idea">
          <span className="campo__etiqueta">Tu nombre</span>
          <input
            className="recorrido__entrada"
            autoComplete="name"
            maxLength={LARGOS_COTIZACION.nombre}
            value={datos.nombre}
            onChange={cambiar("nombre")}
            placeholder="Ej.: Laura Gómez"
            aria-invalid={Boolean(errores.nombre)}
          />
          {errores.nombre && <span className="recorrido__error">{errores.nombre}</span>}
        </label>
        <label className="recorrido__idea">
          <span className="campo__etiqueta">Tu WhatsApp</span>
          <input
            className="recorrido__entrada"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={LARGOS_COTIZACION.telefono}
            value={datos.telefono}
            onChange={cambiar("telefono")}
            placeholder="Ej.: 300 123 4567"
            aria-invalid={Boolean(errores.telefono)}
          />
          {errores.telefono && <span className="recorrido__error">{errores.telefono}</span>}
        </label>

        {/* Campo trampa: invisible para personas; un robot que lo llena no envía nada. */}
        <label className="trampa" aria-hidden="true">
          Sitio web
          <input tabIndex={-1} autoComplete="off" value={datos.sitio} onChange={cambiar("sitio")} />
        </label>

        {error && <p className="recorrido__alerta recorrido__alerta--error">{error}</p>}
        <p className="recorrido__ayuda">
          Al enviar guardamos tu cotización y se abre WhatsApp con el resumen para que nos lo mandes.
        </p>
      </form>
    </>
  );
}

export function Confirmacion({ nombre, enlace, guardada, alOtra }) {
  return (
    <div className="confirmacion-evento" role="status">
      <span className="confirmacion-evento__icono">
        <Icono nombre="chequeo" tam={30} grosor={2.2} />
      </span>
      <h3 className="recorrido__titulo">¡Gracias{nombre ? `, ${nombre.split(" ")[0]}` : ""}!</h3>
      <p>
        {guardada === false
          ? "Envíanos el mensaje que se abrió en WhatsApp: ahí va todo tu pedido y te respondemos con el precio final y las fechas."
          : "Recibimos tu cotización. Envíanos el mensaje que se abrió en WhatsApp y te respondemos con el precio final y las fechas."}
      </p>
      {enlace && (
        <a className="confirmacion-evento__enlace" href={enlace} target="_blank" rel="noreferrer noopener">
          <Icono nombre="whatsapp" tam={18} /> ¿No se abrió WhatsApp? Toca aquí
        </a>
      )}
      <button className="recorrido__atras" onClick={alOtra}>
        Armar otra cotización
      </button>
    </div>
  );
}
