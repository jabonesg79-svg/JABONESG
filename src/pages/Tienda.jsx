import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDatos } from "../estado/contextos.js";
import Hero from "./Hero.jsx";
import Ficha from "./Ficha.jsx";
import Carrito from "./Carrito.jsx";
import { useCarrito } from "../estado/useCarrito.js";
import RecorridoEvento from "./RecorridoEvento.jsx";
import { disenosDeEjemplo, TIPO_EVENTO_EJEMPLO } from "../lib/ejemplosEventos.js";
import ComoFuncionaEventos from "./ComoFuncionaEventos.jsx";
import { ComoComprar, PorQue, Testimonios } from "./SeccionesInicio.jsx";
import { EJEMPLOS } from "../lib/ejemplos.js";
import {
  armarMensaje,
  ETIQUETA_ESTADO,
  estadoTienda,
  limitarCantidad,
  lineaTarjeta,
  miniaturaDe,
  ordenarParaTienda,
  precioDesde,
  valoresSoloEvento,
} from "../lib/dominio.js";
import { beneficiosGuardados, nombreGuardado, slugCatalogo, tieneBeneficio } from "../lib/catalogos.js";
import { useCatalogo } from "../estado/useCatalogo.js";
import { enlaceInstagram, enlaceWhatsApp, money, telefonoLegible } from "../lib/formato.js";
import {
  Boton,
  Buscador,
  Cargando,
  Icono,
  Logotipo,
  LogoImagen,
  Vacio,
} from "../ui/index.jsx";
import { useRevelado } from "../ui/useRevelado.js";
import "./tienda.css";

const ENVIOS = ["Envíos a todo el país", "Entregas locales coordinadas por WhatsApp"];

const PAGOS = ["Efectivo", "Transferencia bancaria", "Nequi y Daviplata"];

/** Solo secciones que existen: un enlace que no lleva a ninguna parte se ve roto. */
const NAVEGACION = [
  { texto: "Catálogo", destino: "#catalogo" },
  { texto: "Nosotros", destino: "#nosotros" },
  { texto: "Eventos", destino: "#eventos" },
  { texto: "Contacto", destino: "#contacto" },
];

const EVENTOS = [
  "Matrimonios",
  "Bautizos",
  "Baby shower",
  "Primeras comuniones",
  "Cumpleaños",
  "Detalles empresariales",
];

/** Palabra por palabra, para que el recorte a dos líneas nunca deje una
    palabra a medias (ver .pieza__beneficio). */
const enPalabras = (texto) =>
  texto.split(/\s+/).map((palabra, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span>{palabra}</span>
    </Fragment>
  ));

export default function Tienda() {
  const { productos, portada, contacto, testimonios, configEventos, tiposEvento, disenos, cargando } = useDatos();
  const [busqueda, setBusqueda] = useState("");
  const [beneficio, setBeneficio] = useState("todos");
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [contactoALaVista, setContactoALaVista] = useState(false);
  // Cantidad elegida en la ficha; la tarjeta siempre agrega de a uno.
  const [cantidades, setCantidades] = useState({});
  const cantidadDe = (p) => limitarCantidad(cantidades[p.id] ?? 1, p);
  const cambiarCantidad = (p) => (n) => setCantidades((c) => ({ ...c, [p.id]: n }));
  // Comprar es siempre por el carrito; WhatsApp directo queda solo para
  // preguntar por un jabón agotado.
  const enlaceAgotado = (p) =>
    estadoTienda(p) === "agotado"
      ? enlaceWhatsApp(contacto.whatsapp, armarMensaje(contacto.mensajes, "agotado", { jabon: p.nombre }))
      : "";

  const carrito = useCarrito();
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [aviso, setAviso] = useState(null);
  const temporizador = useRef(null);
  const enCarrito = carrito.lineas.reduce((s, l) => s + l.cantidad, 0);
  const abrirCarrito = useCallback(() => {
    setAviso(null);
    setCarritoAbierto(true);
  }, []);
  const cerrarCarrito = useCallback(() => setCarritoAbierto(false), []);

  const mostrarAviso = (texto, conEnlace) => {
    clearTimeout(temporizador.current);
    // La clave cambia en cada aviso para que vuelva a entrar con su animación.
    setAviso((a) => ({ texto, conEnlace, clave: (a?.clave || 0) + 1 }));
    temporizador.current = setTimeout(() => setAviso(null), 3800);
  };
  useEffect(() => () => clearTimeout(temporizador.current), []);

  /** Suma `pedida` unidades al carrito, sin pasar del stock. */
  const agregarAlCarrito = (p, pedida) => {
    const yaLleva = carrito.lineas.find((l) => l.id === p.id)?.cantidad || 0;
    const entraron = carrito.agregar(p, pedida);
    setCantidades((c) => ({ ...c, [p.id]: 1 }));
    if (entraron === pedida) return mostrarAviso("Agregado ✓", true);
    if (entraron > 0) {
      return mostrarAviso(`Solo quedan ${p.stock}: agregamos ${entraron} y ya tienes ${yaLleva + entraron}`, true);
    }
    mostrarAviso(
      yaLleva > 0 ? `Ya tienes en el carrito las ${yaLleva} que quedan` : "Tu carrito ya tiene 20 jabones distintos",
      yaLleva > 0,
    );
  };

  const whatsapp = enlaceWhatsApp(contacto.whatsapp, armarMensaje(contacto.mensajes, "general"));
  const whatsappEvento = enlaceWhatsApp(
    contacto.whatsapp,
    armarMensaje(contacto.mensajes, "evento", valoresSoloEvento("evento")),
  );
  const instagram = enlaceInstagram(contacto.instagram);

  // Condiciones de eventos configuradas en el panel; las vacías no se muestran.
  const desde = precioDesde(configEventos);
  const condicionesEvento = [
    desde && { titulo: "Desde", valor: `${money(desde)} por unidad` },
    configEventos.pedidoMinimo > 0 && { titulo: "Pedido mínimo", valor: `${configEventos.pedidoMinimo} unidades` },
    configEventos.diasAnticipacion > 0 && {
      titulo: "Anticipación",
      valor: `${configEventos.diasAnticipacion} días antes del evento`,
    },
    configEventos.empaques?.length > 0 && {
      titulo: "Empaques",
      valor: configEventos.empaques.join(" · "),
      ancha: true,
    },
  ].filter(Boolean);

  // Recorrido de eventos: solo con algún diseño activo. En desarrollo, sin
  // diseños reales, se ven los de muestra (nunca llegan a Firestore).
  const eventos = useMemo(() => {
    if (!import.meta.env.DEV || disenos.length) return { tipos: tiposEvento, disenos };
    const tipos = tiposEvento.length ? tiposEvento : [TIPO_EVENTO_EJEMPLO];
    return { tipos, disenos: disenosDeEjemplo(tipos) };
  }, [tiposEvento, disenos]);
  const hayRecorrido = eventos.disenos.some((d) => d.activo !== false);

  const publicados = useMemo(
    () => [
      ...productos.filter((p) => p.publicado !== false),
      // Muestras solo en desarrollo: nunca llegan a Firestore ni a la tienda publicada.
      ...(import.meta.env.DEV ? EJEMPLOS : []),
    ],
    [productos],
  );

  // Filtros por beneficio: los activos del catálogo, en su orden. Sin
  // catálogo todavía (sin importar o sin conexión), los que traen los jabones.
  // Solo se ofrecen filtros que devuelven algo.
  const { activos: beneficiosCatalogo } = useCatalogo("beneficio");
  const beneficiosDisponibles = useMemo(() => {
    if (beneficiosCatalogo.length) {
      return beneficiosCatalogo.filter((b) => publicados.some((p) => tieneBeneficio(p, b)));
    }
    const vistos = new Map();
    for (const p of publicados) {
      for (const nombre of beneficiosGuardados(p)) {
        const s = slugCatalogo(nombre);
        if (s && !vistos.has(s)) vistos.set(s, { id: `slug:${s}`, slug: s, nombre });
      }
    }
    return [...vistos.values()];
  }, [beneficiosCatalogo, publicados]);
  const beneficioElegido = beneficiosDisponibles.find((b) => b.id === beneficio) || null;

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return ordenarParaTienda(
      publicados
        .filter((p) => !beneficioElegido || tieneBeneficio(p, beneficioElegido))
        .filter((p) =>
          !q
            ? true
            : [p.nombre, p.descripcion, p.beneficioCorto, nombreGuardado(p, "aroma"), nombreGuardado(p, "linea"), p.codigo]
                .filter(Boolean)
                .some((campo) => String(campo).toLowerCase().includes(q)),
        ),
    );
  }, [publicados, busqueda, beneficioElegido]);

  // El botón flotante sobra cuando ya se ven los botones del hero, la franja
  // de WhatsApp o el pie: ahí taparía justo esos botones y enlaces.
  useEffect(() => {
    const objetivos = document.querySelectorAll(".hero__acciones, .cierre, .pie, .recorrido");
    if (!objetivos.length || typeof IntersectionObserver === "undefined") return undefined;
    const visibles = new Set();
    const observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) visibles.add(e.target);
        else visibles.delete(e.target);
      }
      setContactoALaVista(visibles.size > 0);
      // Lo que queda debajo del header fijo no cuenta como "a la vista".
    }, { rootMargin: "-74px 0px 0px 0px" });
    objetivos.forEach((el) => observador.observe(el));
    return () => observador.disconnect();
  },[hayRecorrido]);

  // Re-observa cuando cambia lo que se muestra, para que las piezas nuevas
  // también entren con su animación.
  useRevelado([cargando, visibles.length, beneficio]);

  return (
    <div className="tienda">
      <header className="tienda__barra no-imprimir">
        <div className="contenedor">
          <Logotipo compacto />

          <nav
            id="menu-principal"
            className={`nav ${menuAbierto ? "nav--abierto" : ""}`}
            aria-label="Secciones del sitio"
          >
            {NAVEGACION.map((item) => (
              <a
                key={item.texto}
                className="nav__enlace"
                href={item.destino}
                onClick={() => setMenuAbierto(false)}
              >
                {item.texto}
              </a>
            ))}
          </nav>

          <div className="barra__acciones">
            {whatsapp && (
              <a
                className="barra__whatsapp"
                href={whatsapp}
                target="_blank"
                rel="noreferrer noopener"
                aria-label="Escríbenos por WhatsApp"
              >
                <Icono nombre="whatsapp" tam={18} />
                <span>WhatsApp</span>
              </a>
            )}
            <button
              className="barra__bolsa"
              onClick={abrirCarrito}
              aria-label={enCarrito ? `Ver el carrito, ${enCarrito} ${enCarrito === 1 ? "jabón" : "jabones"}` : "Ver el carrito"}
            >
              <Icono nombre="tienda" tam={22} />
              {enCarrito > 0 && <span className="barra__contador">{enCarrito > 99 ? "99+" : enCarrito}</span>}
            </button>
            <button
              className="barra__menu"
              aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuAbierto}
              aria-controls="menu-principal"
              onClick={() => setMenuAbierto((v) => !v)}
            >
              <Icono nombre={menuAbierto ? "cerrar" : "menu"} tam={22} />
            </button>
          </div>
        </div>
      </header>

      <Hero portada={portada} />

      <section className="seccion--marfil" id="catalogo">
        <div className="contenedor catalogo">
          <div className="catalogo__cabecera revelar">
            <div className="seccion-cabecera">
              <span className="etiqueta">Lo que hay hoy</span>
              <h2 className="seccion-cabecera__titulo">nuestro catálogo</h2>
              <p className="catalogo__conteo">
                {visibles.length} {visibles.length === 1 ? "jabón" : "jabones"}
                {beneficioElegido ? ` · ${beneficioElegido.nombre.toLowerCase()}` : ""}
              </p>
            </div>
            <div className="catalogo__buscador">
              <Buscador
                valor={busqueda}
                alCambiar={setBusqueda}
                placeholder="Buscar por nombre o aroma"
              />
            </div>
          </div>

          {beneficiosDisponibles.length > 0 && (
            <div className="chips revelar" role="group" aria-label="Filtrar por beneficio">
              <button
                className={`chip ${beneficio === "todos" ? "activo" : ""}`}
                aria-pressed={beneficio === "todos"}
                onClick={() => setBeneficio("todos")}
              >
                Todos
              </button>
              {beneficiosDisponibles.map((b) => (
                <button
                  key={b.id}
                  className={`chip ${beneficio === b.id ? "activo" : ""}`}
                  aria-pressed={beneficio === b.id}
                  onClick={() => setBeneficio(b.id)}
                >
                  {b.nombre}
                </button>
              ))}
            </div>
          )}

          {cargando ? (
            <Cargando texto="sacando los jabones del molde" />
          ) : visibles.length === 0 ? (
            <Vacio
              icono="caja"
              titulo="todavía no hay jabones aquí"
              texto="Pronto publicaremos el próximo lote. Vuelve en unos días."
            />
          ) : (
            <div className="rejilla">
              {visibles.map((p) => {
                const estado = estadoTienda(p);
                // La tarjeta usa la miniatura que ya trae el producto: el
                // catálogo no lee ningún documento de fotos.
                const foto = miniaturaDe(p);
                const linea = lineaTarjeta(p);
                const preguntar = enlaceAgotado(p);
                return (
                  <article
                    key={p.id}
                    className={`pieza revelar ${estado === "agotado" ? "pieza--agotada" : ""}`}
                  >
                    <div className="pieza__foto">
                      {foto ? (
                        <img
                          src={foto}
                          alt={`Jabón ${p.nombre}${p.aroma ? `, aroma ${p.aroma.toLowerCase()}` : ""}`}
                          loading="lazy"
                        />
                      ) : (
                        <LogoImagen
                          variante="monograma"
                          ancho={104}
                          className="pieza__marca-agua"
                          alt=""
                        />
                      )}
                      {p.ejemplo && <span className="pieza__ejemplo">Ejemplo</span>}
                    </div>

                    {/* "Disponible" no se anuncia: es lo normal. */}
                    {estado !== "disponible" && (
                      <p className={`pieza__estado pieza__estado--${estado}`}>{ETIQUETA_ESTADO[estado]}</p>
                    )}
                    {/* El botón del nombre se estira sobre toda la tarjeta: tocar
                        cualquier parte abre la ficha, menos el botón de abajo. */}
                    <h3 className="pieza__nombre">
                      <button
                        type="button"
                        className="pieza__abrir"
                        onClick={() => setDetalle(p)}
                        aria-label={`Ver detalle de ${p.nombre}`}
                      >
                        {p.nombre}
                      </button>
                    </h3>
                    {linea && <p className="pieza__beneficio">{enPalabras(linea)}</p>}

                    <div className="pieza__pie">
                      <p className="pieza__precio">{money(p.precioVenta)}</p>
                      {estado === "agotado" ? (
                        preguntar && (
                          <a
                            className="pieza__pedir"
                            href={preguntar}
                            target="_blank"
                            rel="noreferrer noopener"
                            aria-label={`Preguntar por ${p.nombre} por WhatsApp`}
                          >
                            <Icono nombre="whatsapp" tam={16} />
                            Preguntar
                          </a>
                        )
                      ) : (
                        <button
                          type="button"
                          className="pieza__pedir pieza__agregar"
                          onClick={() => agregarAlCarrito(p, 1)}
                          aria-label={`Agregar ${p.nombre} al carrito`}
                        >
                          <Icono nombre="tienda" tam={16} />
                          <span>
                            Agregar<span className="pieza__pedir-extra"> al carrito</span>
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <PorQue />

      {hayRecorrido ? (
        <section className="eventos eventos--recorrido" id="eventos">
          <div className="contenedor">
            <div className="eventos__intro revelar">
              <span className="etiqueta">Recordatorios para eventos</span>
              <h2 className="seccion-cabecera__titulo">jabones para tu celebración</h2>
              <p>Arma tu recordatorio paso a paso y te enviamos la cotización por WhatsApp.</p>
            </div>
            <RecorridoEvento
              tiposEvento={eventos.tipos}
              disenos={eventos.disenos}
              contacto={contacto}
              configEventos={configEventos}
            />
            <ComoFuncionaEventos config={configEventos} />
          </div>
        </section>
      ) : (
      <section className="eventos" id="eventos">
        <div className="contenedor eventos__malla revelar">
          <div className="eventos__texto">
            <span className="etiqueta">Recordatorios para eventos</span>
            <h2 className="seccion-cabecera__titulo">jabones para tu celebración</h2>
            <p>
              Recordatorios hechos a mano con el aroma, el color y la etiqueta de tu evento.
              Cuéntanos la fecha y la cantidad, y te enviamos opciones y precio.
            </p>
            <ul className="eventos__tipos">
              {EVENTOS.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {condicionesEvento.length > 0 && (
              <dl className="eventos__condiciones">
                {condicionesEvento.map((c) => (
                  <div key={c.titulo} className={c.ancha ? "eventos__condicion--ancha" : undefined}>
                    <dt>{c.titulo}</dt>
                    <dd>{c.valor}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {whatsappEvento && (
            <a
              className="eventos__accion"
              href={whatsappEvento}
              target="_blank"
              rel="noreferrer noopener"
            >
              <Boton variante="acento" icono="whatsapp">
                Cotizar mi evento
              </Boton>
            </a>
          )}
        </div>
      </section>
      )}

      <ComoComprar />

      <Testimonios lista={testimonios} />

      {/* Franja delgada: la frase de marca cierra la página junto al contacto. */}
      <section className="cierre revelar" id="contacto">
        <div className="contenedor cierre__fila">
          <p className="script cierre__frase">Bienestar en cada detalle</p>

          {whatsapp && (
            <a className="cierre__boton" href={whatsapp} target="_blank" rel="noreferrer noopener">
              <Boton icono="whatsapp">Escríbenos por WhatsApp</Boton>
            </a>
          )}
        </div>
      </section>

      <footer className="pie">
        <div className="contenedor">
          <div className="pie__malla">
            <div className="pie__bloque">
              <LogoImagen variante="completo" ancho={232} />
              <p>Jabones artesanales hechos a mano, en lotes pequeños.</p>
            </div>

            <div className="pie__bloque">
              <span className="etiqueta">Escríbenos</span>
              {whatsapp && (
                <a className="pie__red" href={whatsapp} target="_blank" rel="noreferrer noopener">
                  <Icono nombre="whatsapp" tam={16} />
                  WhatsApp · {telefonoLegible(contacto.whatsapp)}
                </a>
              )}
              {instagram && (
                <a className="pie__red" href={instagram} target="_blank" rel="noreferrer noopener">
                  <Icono nombre="instagram" tam={16} />
                  Instagram
                </a>
              )}
            </div>

            <div className="pie__bloque">
              <span className="etiqueta">Envíos</span>
              {ENVIOS.map((linea) => (
                <p key={linea}>{linea}</p>
              ))}
            </div>

            <div className="pie__bloque">
              <span className="etiqueta">Pagos</span>
              {PAGOS.map((linea) => (
                <p key={linea}>{linea}</p>
              ))}
            </div>
          </div>

          <div className="divisor pie__divisor">
            <Icono nombre="corazon" tam={12} />
          </div>

          {/* El panel sigue en /admin, pero no se anuncia en la tienda. */}
          <p className="pie__nota">JabonesG · jabones artesanales © {new Date().getFullYear()}</p>
        </div>
      </footer>

      {detalle && (
        <Ficha
          producto={detalle}
          enlaceAgotado={enlaceAgotado(detalle)}
          cantidad={cantidadDe(detalle)}
          alCambiarCantidad={cambiarCantidad(detalle)}
          alAgregar={() => agregarAlCarrito(detalle, cantidadDe(detalle))}
          alCerrar={() => setDetalle(null)}
        />
      )}

      {carritoAbierto && (
        <Carrito
          carrito={carrito}
          catalogo={publicados}
          contacto={contacto}
          alCerrar={cerrarCarrito}
          alVerCatalogo={() => {
            setCarritoAbierto(false);
            setDetalle(null);
            document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth" });
          }}
        />
      )}

      {aviso && (
        <div key={aviso.clave} className="aviso-carrito" role="status">
          <span>{aviso.texto}</span>
          {aviso.conEnlace && (
            <button onClick={() => { setDetalle(null); abrirCarrito(); }}>Ver carrito</button>
          )}
        </div>
      )}

      {/* Solo para dudas: los pedidos salen del carrito. */}
      {whatsapp && !carritoAbierto && (
        <a
          className={`whatsapp-flotante no-imprimir ${contactoALaVista ? "whatsapp-flotante--oculto" : ""}`}
          aria-hidden={contactoALaVista || undefined}
          tabIndex={contactoALaVista ? -1 : undefined}
          href={whatsapp}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="¿Dudas? Escríbenos por WhatsApp"
          title="¿Dudas? Escríbenos"
        >
          <Icono nombre="whatsapp" tam={28} />
        </a>
      )}

    </div>
  );
}
