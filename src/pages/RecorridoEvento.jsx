import { useEffect, useMemo, useRef, useState } from "react";
import {
  anticipoPedido,
  armarMensaje,
  condicionesDiseno,
  desdeDiseno,
  diasHasta,
  esUrlFoto,
  MAX_CANTIDAD_EVENTO,
  mensajesParaRecorrido,
  precioEnTramos,
  PRESENTACIONES_EVENTO,
  telefonoValido,
  textoAnticipo,
  valoresSoloEvento,
} from "../lib/dominio.js";
import { crearCotizacion } from "../lib/datos.js";
import { aromasDeDiseno, coloresDeDiseno, opcionesPaso } from "../lib/catalogos.js";
import { useCatalogo } from "../estado/useCatalogo.js";
import { enlaceWhatsApp, fechaLarga, money } from "../lib/formato.js";
import { Boton, Icono, LogoImagen, Modal } from "../ui/index.jsx";
import FotoProducto from "../ui/FotoProducto.jsx";
import { Confirmacion, PasoCantidadFecha, PasoPresentacion, PasoResumen } from "./RecorridoEnvio.jsx";
import "./recorrido.css";

/* Recorrido de compra de recordatorios: un paso por pantalla, barra de
   progreso y resumen de lo elegido siempre arriba. Termina guardando la
   cotización y abriendo WhatsApp con el resumen. */

const PASOS = ["Evento", "Diseño", "Color y aroma", "Presentación", "Cantidad y fecha", "Resumen"];

export const PROPIA = "propia";
const LARGO_IDEA = 300;

/** Antispam: una cotización por minuto en este navegador. */
const CLAVE_ULTIMO_ENVIO = "jabonesg:ultima-cotizacion";
const ESPERA_ENVIO = 60000;

/** Lo que muestra la tarjeta de un diseño: su miniatura o la primera URL. */
const fotoTarjeta = (d) => d.miniatura || (d.fotos || []).find(esUrlFoto) || "";

/** "AAAA-MM-DD" de hoy más `dias`, en hora local. */
const diaMas = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const ultimoEnvio = () => {
  try {
    return Number(localStorage.getItem(CLAVE_ULTIMO_ENVIO)) || 0;
  } catch {
    return 0;
  }
};

const DATOS_VACIOS = { nombre: "", telefono: "", sitio: "" };

export default function RecorridoEvento({ tiposEvento, disenos, contacto, configEventos }) {
  const [paso, setPaso] = useState(1);
  const [tipoId, setTipoId] = useState(null);
  const [disenoId, setDisenoId] = useState(null);
  const [idea, setIdea] = useState("");
  const [color, setColor] = useState(null);
  const [aroma, setAroma] = useState(null);
  const [presentacion, setPresentacion] = useState(null);
  const [etiqueta, setEtiqueta] = useState("");
  const [cantidadElegida, setCantidadElegida] = useState(null);
  const [fecha, setFecha] = useState("");
  const [datos, setDatos] = useState(DATOS_VACIOS);
  const [errores, setErrores] = useState({});
  const [errorEnvio, setErrorEnvio] = useState("");
  const [enviado, setEnviado] = useState(null);
  const [fichaDe, setFichaDe] = useState(null);
  const raiz = useRef(null);
  const primerPintado = useRef(true);
  // Una sola fuente para colores y aromas: el catálogo (ver lib/catalogos.js).
  const { todos: catalogo } = useCatalogo("color");

  // Un tipo se puede elegir si está activo y tiene al menos un diseño activo.
  const disenosDe = (id) => disenos.filter((d) => d.activo !== false && d.tipos?.includes(id));
  // Los que se pueden elegir van primero; dentro de cada grupo, el orden del panel.
  const tipos = tiposEvento
    .map((t) => ({ ...t, disponible: t.estado !== "proximamente" && disenosDe(t.id).length > 0 }))
    .sort((a, b) => Number(b.disponible) - Number(a.disponible));
  const tipo = tipos.find((t) => t.id === tipoId) || null;
  const delTipo = tipo ? disenosDe(tipo.id) : [];
  const diseno = disenoId === PROPIA ? null : delTipo.find((d) => d.id === disenoId) || null;

  // Colores y aromas marcados en el diseño; si no marcó ninguno (o es idea
  // propia), todos los activos del catálogo. El paso nunca queda vacío.
  const colores = useMemo(() => opcionesPaso(coloresDeDiseno(diseno), catalogo, "color"), [diseno, catalogo]);
  const aromas = useMemo(() => opcionesPaso(aromasDeDiseno(diseno), catalogo, "aroma"), [diseno, catalogo]);

  /* ---------- Precio, cantidad, fecha y anticipo ---------- */

  // Mínimo y anticipación del diseño; con idea propia, los generales.
  const condiciones = condicionesDiseno(diseno, configEventos);
  const minimo = Math.max(1, condiciones.minimo);
  // Lo que se ve en el campo (puede estar a medio escribir) y el número que cuenta.
  const cantidad = cantidadElegida ?? minimo;
  const cantidadNum = Math.min(MAX_CANTIDAD_EVENTO, Math.max(minimo, Number(cantidad) || minimo));
  const tramos = useMemo(
    () =>
      [...(diseno?.precios?.[presentacion] || [])]
        .filter((t) => Number(t.precio) > 0)
        .sort((a, b) => Number(a.desde) - Number(b.desde)),
    [diseno, presentacion],
  );
  const precioUnitario = precioEnTramos(tramos, cantidadNum);
  const total = precioUnitario * cantidadNum;
  // El tramo siguiente, si baja el precio: "Desde 50 unidades pagas $X c/u".
  const siguienteTramo = tramos.find((t) => Number(t.desde) > cantidadNum && Number(t.precio) < precioUnitario) || null;
  const atajos = [...new Set([minimo, ...tramos.map((t) => Number(t.desde)), 20, 50, 100])]
    // Un atajo de "1" no ayuda a nadie: solo se ofrece el mínimo si es mayor.
    .filter((n) => n >= minimo && n <= MAX_CANTIDAD_EVENTO && (n > 1 || minimo > 1))
    .sort((a, b) => a - b)
    .slice(0, 5);
  const anticipo = anticipoPedido(configEventos, cantidadNum, total);
  const textoCondiciones = textoAnticipo(configEventos, cantidadNum, total);

  const desdePorPresentacion = Object.fromEntries(
    PRESENTACIONES_EVENTO.map((p) => {
      const lista = (diseno?.precios?.[p.id] || []).map((t) => Number(t.precio)).filter((x) => x > 0);
      return [p.id, lista.length ? Math.min(...lista) : 0];
    }),
  );

  const dias = diasHasta(fecha);
  const errorFecha = fecha && dias !== null && dias <= 0 ? "Elige una fecha a partir de mañana." : "";
  const avisoFecha =
    fecha && dias > 0 && condiciones.anticipacion > 0 && dias < condiciones.anticipacion
      ? `Pedimos al menos ${condiciones.anticipacion} días de anticipación. Envíala igual y te decimos si alcanzamos a tiempo.`
      : !fecha && condiciones.anticipacion > 0
        ? `Pide con al menos ${condiciones.anticipacion} días de anticipación.`
        : "";

  // Al cambiar de paso, el recorrido vuelve a quedar arriba (bajo el header fijo).
  useEffect(() => {
    if (primerPintado.current) {
      primerPintado.current = false;
      return;
    }
    const caja = raiz.current?.getBoundingClientRect();
    if (caja && caja.top < 0) raiz.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [paso, enviado]);

  const elegirTipo = (t) => {
    if (t.id !== tipoId) {
      setTipoId(t.id);
      setDisenoId(null);
      setColor(null);
      setAroma(null);
      setPresentacion(null);
      setCantidadElegida(null);
    }
    setPaso(2);
  };

  const elegirDiseno = (id) => {
    if (id !== disenoId) {
      setDisenoId(id);
      setColor(null);
      setAroma(null);
      setCantidadElegida(null);
    }
    setFichaDe(null);
    if (id !== PROPIA) setPaso(3);
  };

  const elegirPresentacion = (id) => {
    setPresentacion(id);
    // "Jabón solo" no pide nada más; "Empacado" pide el texto de la etiqueta.
    if (id === "solo") setPaso(5);
  };

  // Un color o aroma solo se exige si el diseño ofrece alguno.
  const pasoCompleto = {
    1: Boolean(tipo),
    2: Boolean(diseno) || (disenoId === PROPIA && idea.trim().length > 0),
    3: (colores.length === 0 || Boolean(color)) && (aromas.length === 0 || Boolean(aroma)),
    4: Boolean(presentacion),
    5: Number(cantidad) >= minimo && Number(cantidad) <= MAX_CANTIDAD_EVENTO && Boolean(fecha) && !errorFecha,
  };
  const puedeSeguir = Boolean(pasoCompleto[paso]);

  const faltaTexto = {
    1: "Elige el tipo de evento",
    2: disenoId === PROPIA ? "Cuéntanos tu idea" : "Elige un diseño",
    3: colores.length && !color ? "Elige un color" : "Elige un aroma",
    4: "Elige la presentación",
    5: !fecha ? "Elige la fecha del evento" : errorFecha ? "Revisa la fecha" : "Revisa la cantidad",
  }[paso];

  const nombrePresentacion = PRESENTACIONES_EVENTO.find((p) => p.id === presentacion);
  const resumen = [
    tipo && { paso: 1, texto: tipo.nombre },
    disenoId && { paso: 2, texto: diseno ? diseno.nombre : "Mi propia idea" },
    color && { paso: 3, texto: color.nombre, muestra: color.hex },
    aroma && { paso: 3, texto: aroma.nombre },
    nombrePresentacion && paso > 4 && { paso: 4, texto: nombrePresentacion.corto },
    paso > 5 && { paso: 5, texto: `${cantidadNum} u.` },
    paso > 5 && fecha && { paso: 5, texto: fechaLarga(fecha).replace(/ de \d{4}$/, "") },
  ].filter(Boolean);

  // Sin precio no hay monto: se dice el porcentaje, nunca "$ 0".
  const textoAnticipoCorto = !anticipo.aplica
    ? ""
    : anticipo.valor > 0
      ? `${money(anticipo.valor)} (${anticipo.porcentaje}%)`
      : `${anticipo.porcentaje}% del total`;

  const filasResumen = [
    ["Evento", tipo?.nombre],
    ["Diseño", diseno ? diseno.nombre : `Idea propia: ${idea.trim()}`],
    ["Color", color?.nombre],
    ["Aroma", aroma?.nombre],
    ["Presentación", nombrePresentacion?.texto],
    ["Etiqueta", presentacion === "empacado" ? etiqueta.trim() || "La definimos juntos" : ""],
    ["Cantidad", `${cantidadNum} unidades`],
    ["Precio unitario", precioUnitario ? money(precioUnitario) : "A cotizar"],
    ["Total estimado", precioUnitario ? money(total) : "A cotizar", true],
    ["Anticipo", textoAnticipoCorto],
    ["Fecha del evento", fecha ? fechaLarga(fecha) : ""],
  ].filter(([, valor]) => valor);

  const mensajeEvento = (nombre) =>
    enlaceWhatsApp(
      contacto.whatsapp,
      armarMensaje(contacto.mensajes, "evento", valoresSoloEvento(nombre)),
    );

  const enviar = (e) => {
    e.preventDefault();
    setErrorEnvio("");
    // Un robot que llenó el campo trampa ve la confirmación, pero no se guarda nada.
    if (datos.sitio) {
      setEnviado({ nombre: datos.nombre, enlace: null });
      return;
    }
    const nuevosErrores = {
      nombre: datos.nombre.trim() ? "" : "Escribe tu nombre.",
      telefono: telefonoValido(datos.telefono) ? "" : "Escribe un número de WhatsApp válido.",
    };
    setErrores(nuevosErrores);
    if (nuevosErrores.nombre || nuevosErrores.telefono) {
      // El botón va pegado abajo: lleva al campo con error para que se vea.
      requestAnimationFrame(() => {
        const campo = document.querySelector('#form-cotizacion [aria-invalid="true"]');
        campo?.scrollIntoView({ behavior: "smooth", block: "center" });
        campo?.focus({ preventScroll: true });
      });
      return;
    }

    const espera = ESPERA_ENVIO - (Date.now() - ultimoEnvio());
    if (espera > 0) {
      setErrorEnvio(`Acabas de enviar una cotización. Espera ${Math.ceil(espera / 1000)} segundos para enviar otra.`);
      requestAnimationFrame(() =>
        document.querySelector("#form-cotizacion .recorrido__alerta--error")?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
      return;
    }

    const valores = {
      evento: tipo?.nombre || "",
      diseno: diseno ? diseno.nombre : `idea propia (${idea.trim()})`,
      color: color?.nombre || "",
      aroma: aroma?.nombre || "",
      presentacion: nombrePresentacion?.texto || "",
      etiqueta: presentacion === "empacado" ? etiqueta.trim() : "",
      cantidad: cantidadNum,
      total: precioUnitario ? money(total) : "a cotizar",
      anticipo: textoAnticipoCorto,
      fecha: fecha ? fechaLarga(fecha) : "",
      nombre: datos.nombre.trim(),
    };
    const mensaje = armarMensaje(mensajesParaRecorrido(contacto.mensajes), "evento", valores);
    const enlace = enlaceWhatsApp(contacto.whatsapp, mensaje);

    try {
      localStorage.setItem(CLAVE_ULTIMO_ENVIO, String(Date.now()));
    } catch {
      /* Sin almacenamiento local no hay tope por minuto; las reglas igual acotan. */
    }
    // WhatsApp se abre dentro del clic (después de un await el navegador lo bloquearía).
    if (enlace) window.open(enlace, "_blank", "noopener");
    setEnviado({ nombre: datos.nombre.trim(), enlace, guardada: null });

    // Los diseños y tipos de ejemplo solo existen en desarrollo: no se guardan.
    if (diseno?.ejemplo || delTipo.some((d) => d.ejemplo) || String(tipo?.id).startsWith("ejemplo-")) {
      setEnviado((e) => e && { ...e, guardada: true });
      return;
    }
    crearCotizacion({
      ...valores,
      diseno: diseno ? diseno.nombre : "Idea propia",
      disenoId: diseno?.id || "",
      // Ids del catálogo (los diseños viejos pueden no tenerlos: van vacíos).
      colorId: color?.id || "",
      aromaId: aroma?.id || "",
      idea: disenoId === PROPIA ? idea : "",
      presentacion: presentacion || "",
      telefono: datos.telefono,
      precioUnitario,
      total,
      anticipo: anticipo.valor,
      fecha,
      mensaje,
    })
      .then(() => setEnviado((e) => e && { ...e, guardada: true }))
      .catch((err) => {
        // WhatsApp ya se abrió: la clienta igual puede mandar el resumen.
        console.error("[eventos] no se pudo guardar la cotización", err);
        setEnviado((e) => e && { ...e, guardada: false });
      });
  };

  const empezarOtra = () => {
    setEnviado(null);
    setPaso(1);
    setTipoId(null);
    setDisenoId(null);
    setIdea("");
    setColor(null);
    setAroma(null);
    setPresentacion(null);
    setEtiqueta("");
    setCantidadElegida(null);
    setFecha("");
    setDatos((d) => ({ ...DATOS_VACIOS, nombre: d.nombre, telefono: d.telefono }));
    setErrores({});
  };

  if (enviado) {
    return (
      <div className="recorrido" ref={raiz}>
        <div className="recorrido__cuerpo">
          <Confirmacion
            nombre={enviado.nombre}
            enlace={enviado.enlace}
            guardada={enviado.guardada}
            alOtra={empezarOtra}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="recorrido" ref={raiz}>
      <div className="recorrido__cabeza">
        <div className="recorrido__progreso">
          <p className="recorrido__contador">
            <span>
              Paso {paso} de {PASOS.length}
            </span>
            <strong>{PASOS[paso - 1]}</strong>
          </p>
          <ol className="recorrido__barra" aria-label={`Paso ${paso} de ${PASOS.length}`}>
            {PASOS.map((nombre, i) => (
              <li
                key={nombre}
                className={i + 1 < paso ? "hecho" : i + 1 === paso ? "actual" : undefined}
                aria-current={i + 1 === paso ? "step" : undefined}
              >
                <span className="sr-solo">{nombre}</span>
              </li>
            ))}
          </ol>
        </div>

        {resumen.length > 0 && (
          <ul className="recorrido__resumen" aria-label="Lo que llevas elegido">
            {resumen.map((r) => (
              <li key={r.texto + r.paso}>
                <button onClick={() => setPaso(r.paso)} aria-label={`Cambiar ${r.texto}`}>
                  {r.muestra && <span className="recorrido__muestra" style={{ background: r.muestra }} />}
                  {r.texto}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="recorrido__cuerpo" key={paso}>
        {paso === 1 && (
          <PasoEvento tipos={tipos} elegido={tipoId} alElegir={elegirTipo} enlaceProximamente={mensajeEvento} />
        )}

        {paso === 2 && tipo && (
          <PasoDiseno
            disenos={delTipo}
            elegido={disenoId}
            idea={idea}
            alCambiarIdea={setIdea}
            alAbrir={setFichaDe}
            alElegirPropia={() => elegirDiseno(PROPIA)}
          />
        )}

        {paso === 3 && (
          <PasoColorAroma
            disenoId={diseno?.ejemplo ? null : diseno?.id}
            colores={colores}
            aromas={aromas}
            color={color}
            aroma={aroma}
            alElegirColor={setColor}
            alElegirAroma={setAroma}
            propia={disenoId === PROPIA}
          />
        )}

        {paso === 4 && (
          <PasoPresentacion
            diseno={diseno}
            desdePorPresentacion={desdePorPresentacion}
            elegida={presentacion}
            alElegir={elegirPresentacion}
            etiqueta={etiqueta}
            alCambiarEtiqueta={setEtiqueta}
            evento={tipo?.nombre || ""}
          />
        )}

        {paso === 5 && (
          <PasoCantidadFecha
            cantidad={cantidad}
            minimo={minimo}
            atajos={atajos}
            alCambiarCantidad={setCantidadElegida}
            precioUnitario={precioUnitario}
            total={total}
            siguienteTramo={siguienteTramo}
            fecha={fecha}
            alCambiarFecha={setFecha}
            fechaMinima={diaMas(1)}
            avisoFecha={avisoFecha}
            errorFecha={errorFecha}
            anticipo={anticipo}
            textoCondiciones={textoCondiciones}
          />
        )}

        {paso === 6 && (
          <PasoResumen
            diseno={diseno}
            filas={filasResumen}
            anticipo={anticipo}
            textoCondiciones={textoCondiciones}
            datos={datos}
            alCambiarDatos={setDatos}
            errores={errores}
            error={errorEnvio}
            alEnviar={enviar}
          />
        )}
      </div>

      <div className="recorrido__nav">
        {!puedeSeguir && paso < 6 && (
          <p className="recorrido__falta" id="recorrido-falta">
            {faltaTexto} para seguir
          </p>
        )}
        <button
          className="recorrido__atras"
          onClick={() => setPaso((p) => Math.max(1, p - 1))}
          disabled={paso === 1}
        >
          <Icono nombre="flecha" tam={18} style={{ transform: "rotate(180deg)" }} />
          Atrás
        </button>
        {paso < 6 ? (
          <button
            className="recorrido__siguiente"
            onClick={() => setPaso((p) => Math.min(PASOS.length, p + 1))}
            disabled={!puedeSeguir}
            aria-describedby={!puedeSeguir ? "recorrido-falta" : undefined}
          >
            Siguiente
            <Icono nombre="flecha" tam={18} />
          </button>
        ) : (
          <button className="recorrido__siguiente recorrido__enviar" type="submit" form="form-cotizacion">
            <Icono nombre="whatsapp" tam={18} />
            Enviar mi cotización
          </button>
        )}
      </div>

      {fichaDe && (
        <FichaDiseno
          diseno={fichaDe}
          elegido={fichaDe.id === disenoId}
          alElegir={() => elegirDiseno(fichaDe.id)}
          alCerrar={() => setFichaDe(null)}
        />
      )}
    </div>
  );
}

/* ---------- Paso 1: tipo de evento ---------- */

function PasoEvento({ tipos, elegido, alElegir, enlaceProximamente }) {
  return (
    <>
      <h3 className="recorrido__titulo">¿Qué vas a celebrar?</h3>
      <div className="recorrido__rejilla">
        {tipos.map((t) => {
          const contenido = (
            <>
              <div className="opcion__foto">
                {t.foto ? (
                  <img src={t.foto} alt="" loading="lazy" />
                ) : (
                  <LogoImagen variante="monograma" ancho={72} className="opcion__marca-agua" alt="" />
                )}
                {!t.disponible && <span className="opcion__sello">Próximamente</span>}
              </div>
              <span className="opcion__nombre">{t.nombre}</span>
              {!t.disponible && (
                <span className="opcion__nota">
                  <Icono nombre="whatsapp" tam={14} /> escríbenos
                </span>
              )}
            </>
          );
          if (!t.disponible) {
            const enlace = enlaceProximamente(t.nombre);
            return enlace ? (
              <a
                key={t.id}
                className="opcion opcion--pronto"
                href={enlace}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={`${t.nombre}: próximamente, escríbenos por WhatsApp`}
              >
                {contenido}
              </a>
            ) : (
              <div key={t.id} className="opcion opcion--pronto">
                {contenido}
              </div>
            );
          }
          return (
            <button
              key={t.id}
              className={`opcion ${elegido === t.id ? "opcion--elegida" : ""}`}
              aria-pressed={elegido === t.id}
              onClick={() => alElegir(t)}
            >
              {contenido}
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Paso 2: diseño ---------- */

function PasoDiseno({ disenos, elegido, idea, alCambiarIdea, alAbrir, alElegirPropia }) {
  return (
    <>
      <h3 className="recorrido__titulo">Elige el diseño</h3>
      <p className="recorrido__ayuda">Toca un diseño para ver sus fotos y detalles.</p>
      <div className="recorrido__rejilla">
        {disenos.map((d) => {
          const desde = desdeDiseno(d);
          const foto = fotoTarjeta(d);
          return (
            <button
              key={d.id}
              className={`opcion ${elegido === d.id ? "opcion--elegida" : ""}`}
              aria-pressed={elegido === d.id}
              onClick={() => alAbrir(d)}
            >
              <div className="opcion__foto">
                {foto ? (
                  <img src={foto} alt="" loading="lazy" />
                ) : (
                  <LogoImagen variante="monograma" ancho={72} className="opcion__marca-agua" alt="" />
                )}
                {d.ejemplo && <span className="pieza__ejemplo">Ejemplo</span>}
              </div>
              <span className="opcion__nombre">{d.nombre}</span>
              {desde > 0 && <span className="opcion__precio">desde {money(desde)} c/u</span>}
            </button>
          );
        })}

        <button
          className={`opcion opcion--idea ${elegido === PROPIA ? "opcion--elegida" : ""}`}
          aria-pressed={elegido === PROPIA}
          onClick={alElegirPropia}
        >
          <div className="opcion__foto opcion__foto--idea">
            <span aria-hidden="true">✨</span>
          </div>
          <span className="opcion__nombre">Tengo mi propia idea</span>
          <span className="opcion__precio">la cotizamos contigo</span>
        </button>
      </div>

      {elegido === PROPIA && (
        <label className="recorrido__idea">
          <span className="campo__etiqueta">Cuéntanos tu idea</span>
          <textarea
            rows={4}
            maxLength={LARGO_IDEA}
            value={idea}
            onChange={(e) => alCambiarIdea(e.target.value)}
            placeholder="Ej.: jabón en forma de corona, con las iniciales del bebé"
            autoFocus
          />
          <span className="recorrido__nota">
            <Icono nombre="whatsapp" tam={14} /> Envía tu foto de referencia por WhatsApp cuando nos escribas.
            <span className="recorrido__largo">
              {idea.length}/{LARGO_IDEA}
            </span>
          </span>
        </label>
      )}
    </>
  );
}

/* ---------- Paso 3: color y aroma ---------- */

/** Mismo color o aroma: por id; los de diseños viejos (sin id), por nombre. */
const igual = (a, b) => Boolean(a && b) && (a.id && b.id ? a.id === b.id : a.nombre === b.nombre);

function PasoColorAroma({ disenoId, colores, aromas, color, aroma, alElegirColor, alElegirAroma, propia }) {
  return (
    <>
      <h3 className="recorrido__titulo">Color y aroma</h3>
      {propia && (
        <p className="recorrido__ayuda">Estos son los colores y aromas que trabajamos; los afinamos contigo.</p>
      )}

      <section className="recorrido__bloque" aria-label="Color">
        <h4 className="etiqueta">Color</h4>
        {colores.length ? (
          <div className="colores" role="radiogroup" aria-label="Color">
            {colores.map((c) => {
              const activo = igual(color, c);
              return (
                <button
                  key={c.id || c.nombre}
                  className={`color ${activo ? "color--elegido" : ""}`}
                  role="radio"
                  aria-checked={activo}
                  onClick={() => alElegirColor(c)}
                >
                  <span className="color__muestra" style={{ background: c.hex }}>
                    {activo && <Icono nombre="chequeo" tam={18} grosor={2.4} />}
                  </span>
                  <span className="color__nombre">{c.nombre}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="recorrido__ayuda">El color lo acordamos contigo.</p>
        )}
        {color?.foto && disenoId && (
          <figure className="recorrido__referencia">
            <FotoProducto productoId={disenoId} coleccion="disenos" foto={color.foto} alt={`Así se ve en ${color.nombre}`} loading="lazy" />
            <figcaption>Así se ve en {color.nombre}</figcaption>
          </figure>
        )}
      </section>

      <section className="recorrido__bloque" aria-label="Aroma">
        <h4 className="etiqueta">Aroma</h4>
        {aromas.length ? (
          <div className="aromas" role="radiogroup" aria-label="Aroma">
            {aromas.map((a) => (
              <button
                key={a.id || a.nombre}
                className={`chip aroma ${igual(aroma, a) ? "activo" : ""}`}
                role="radio"
                aria-checked={igual(aroma, a)}
                onClick={() => alElegirAroma(a)}
              >
                {a.nombre}
              </button>
            ))}
          </div>
        ) : (
          <p className="recorrido__ayuda">El aroma lo acordamos contigo.</p>
        )}
      </section>
    </>
  );
}

/* ---------- Ficha de un diseño ---------- */

function FichaDiseno({ diseno: d, elegido, alElegir, alCerrar }) {
  const fotos = d.fotos || [];
  const [actual, setActual] = useState(0);
  const precios = PRESENTACIONES_EVENTO.map((p) => {
    const lista = (d.precios?.[p.id] || []).map((t) => Number(t.precio)).filter((x) => x > 0);
    return lista.length ? [p.corto, `desde ${money(Math.min(...lista))} c/u`] : null;
  }).filter(Boolean);

  return (
    <Modal ancho titulo={d.nombre} alCerrar={alCerrar}>
      <div className="ficha">
        <div className="ficha__galeria">
          <div className="ficha__foto">
            {fotos.length ? (
              <FotoProducto
                productoId={d.id}
                coleccion="disenos"
                foto={fotos[actual]}
                alt={`${d.nombre}, foto ${actual + 1} de ${fotos.length}`}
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
                    productoId={d.id}
                    coleccion="disenos"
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
          {d.descripcion && <p className="ficha__descripcion">{d.descripcion}</p>}

          {precios.length > 0 && (
            <dl className="ficha__datos">
              {precios.map(([clave, valor]) => (
                <div key={clave}>
                  <dt>{clave}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          )}

          {coloresDeDiseno(d).length > 0 && (
            <section className="ficha__bloque">
              <h3 className="etiqueta">Colores</h3>
              <ul className="ficha__colores">
                {coloresDeDiseno(d).map((c) => (
                  <li key={c.nombre}>
                    <span className="recorrido__muestra" style={{ background: c.hex }} />
                    {c.nombre}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {aromasDeDiseno(d).length > 0 && (
            <section className="ficha__bloque">
              <h3 className="etiqueta">Aromas</h3>
              <p>{aromasDeDiseno(d).map((a) => a.nombre).join(" · ")}</p>
            </section>
          )}

          <div className="ficha__compra">
            <Boton icono="chequeo" bloque onClick={alElegir}>
              {elegido ? "Seguir con este diseño" : "Elegir este diseño"}
            </Boton>
          </div>
        </div>
      </div>
    </Modal>
  );
}
