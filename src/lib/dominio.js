import { money } from "./formato.js";
import { beneficiosGuardados, pedidoEventoADocumento } from "./catalogos.js";

/* Vocabulario del negocio: jabones artesanales.
   Aromas, colores, presentaciones, líneas, tipos de piel y beneficios ya no
   viven aquí: son catálogos editables desde el panel (ver lib/catalogos.js).
   Lo que queda en este archivo son reglas del negocio, no listas para elegir. */

export const FORMAS_PAGO = ["Efectivo", "Nequi", "Daviplata", "Transferencia", "Crédito"];

/* ---------- Ventas ---------- */

/** Un comprobante anulado (y sus líneas) no cuenta en ninguna cifra. */
export const vigente = (registro) => !registro?.anulada;

/** Lo que de verdad entró por una línea de venta: precio × cantidad menos su
    parte del descuento del comprobante. */
export const ingresoLinea = (v) =>
  (Number(v.precioVenta) || 0) * (Number(v.cantidad) || 0) - (Number(v.descuento) || 0);

/** Monto del descuento en pesos, nunca negativo ni mayor que el subtotal. */
export const montoDescuento = (subtotal, tipo, valor) => {
  const v = Math.max(0, Number(valor) || 0);
  const monto = tipo === "porcentaje" ? Math.round((subtotal * Math.min(v, 100)) / 100) : Math.round(v);
  return Math.min(monto, Math.max(0, subtotal));
};

export const PRODUCTO_VACIO = {
  codigo: "",
  nombre: "",
  descripcion: "",
  // Cada opción del catálogo se guarda con su id y el nombre del momento;
  // `linea`, `aroma`, `presentacion`, `tipoPiel` y `beneficios` repiten el
  // nombre para lo que todavía lee el texto (ventas, búsqueda, tienda).
  lineaId: "",
  lineaNombre: "",
  linea: "",
  aromaId: "",
  aromaNombre: "",
  aroma: "",
  presentacionId: "",
  presentacionNombre: "",
  presentacion: "",
  pesoGramos: "",
  ingredientes: "",
  lote: "",
  fechaElaboracion: "",
  costoProduccion: "",
  precioVenta: "",
  stock: "",
  stockMinimo: "3",
  imagen: "",
  publicado: true,
  // Ficha de la tienda
  beneficioCorto: "",
  beneficiosIds: [],
  beneficiosNombres: [],
  beneficios: [],
  tipoPielId: "",
  tipoPielNombre: "",
  tipoPiel: "",
  modoUso: "",
  fotos: [],
  miniatura: "",
  nuevo: false,
};

/** Un producto está agotado o por agotarse según su propio mínimo. */
export const estadoStock = (producto) => {
  const stock = Number(producto?.stock) || 0;
  const minimo = Number(producto?.stockMinimo) || 0;
  if (stock <= 0) return "agotado";
  if (stock <= minimo) return "bajo";
  return "ok";
};

/** Cómo se presenta un producto en la tienda: el stock manda sobre "nuevo". */
export const estadoTienda = (producto) => {
  if ((Number(producto?.stock) || 0) <= 0) return "agotado";
  return producto?.nuevo ? "nuevo" : "disponible";
};

/** Unidades que se pueden pedir de un jabón: de 1 al stock disponible. */
export const topeCantidad = (p) => Math.max(0, Math.floor(Number(p?.stock) || 0));

export const limitarCantidad = (cantidad, p) =>
  Math.min(Math.max(1, Math.floor(Number(cantidad) || 1)), Math.max(1, topeCantidad(p)));

export const ETIQUETA_ESTADO = { disponible: "Disponible", nuevo: "Nuevo", agotado: "Agotado" };

/** Tope del "Beneficio corto" en Inventario. Lo que se pegó más largo quedó
    cortado justo ahí, a veces a media palabra ("aroma a vainill"). */
export const LARGO_BENEFICIO_CORTO = 90;

/** Tope anterior. Los textos guardados cuando el campo cortaba en 80 siguen
    en la base con la última palabra a medias; hay que seguir reconociéndolos. */
export const LARGO_BENEFICIO_CORTO_ANTERIOR = 80;

/** Pasado este largo el contador de Inventario se pone en aviso (caramelo). */
export const AVISO_BENEFICIO_CORTO = 70;

/** Contador del campo "Beneficio corto": "N/90" y si ya está cerca del tope. */
export const contadorBeneficioCorto = (texto) => {
  const n = String(texto ?? "").length;
  return { texto: `${n}/${LARGO_BENEFICIO_CORTO}`, aviso: n > AVISO_BENEFICIO_CORTO };
};

/** Un texto que llegó justo al tope y no cierra con puntuación se cortó: se
    quita la última palabra (quizá a medias) y se ponen puntos suspensivos.

    Desde aquí no se sabe si esa última palabra quedó entera: el campo de
    Inventario tiene maxLength y el navegador corta lo pegado justo en el tope,
    sin avisar ("aroma a vainill"). Por eso se sacrifica siempre, aunque a veces
    estuviera completa ("con una agradable" queda "con una…"): mejor una
    palabra de menos que una a medias. */
export const sinPalabraCortada = (texto, largo) => {
  const t = String(texto || "").trim();
  if (!largo || t.length < largo || /[.!?…)]$/.test(t)) return t;
  const corte = t.lastIndexOf(" ");
  if (corte <= 0) return t;
  return `${t.slice(0, corte).replace(/[\s,;:.\-–—]+$/, "")}…`;
};

/** El beneficio corto listo para mostrar (tarjeta y ficha), sin palabra a medias.

    Se cortó en el tope de hoy (90) o, si se guardó antes, en el de entonces
    (80). sinPalabraCortada solo mira un tope, y con 90 un texto viejo de 80
    ("aroma a vainill") ya no lo alcanzaría: por eso un texto de exactamente 80
    sin puntuación final también se trata como cortado. Costo: uno nuevo de
    justo 80 caracteres sin punto pierde su última palabra; preferible a dejar
    a la vista los viejos a medias. */
export const lemaBeneficioCorto = (texto) => {
  const t = String(texto || "").trim();
  const tope = t.length === LARGO_BENEFICIO_CORTO_ANTERIOR ? LARGO_BENEFICIO_CORTO_ANTERIOR : LARGO_BENEFICIO_CORTO;
  return sinPalabraCortada(t, tope);
};

/** La línea bajo el nombre en la tarjeta: siempre un beneficio, nunca el
    aroma (el aroma va en la ficha). El beneficio corto y, si falta, el
    primer beneficio del catálogo. */
export const lineaTarjeta = (producto) =>
  lemaBeneficioCorto(producto?.beneficioCorto) || beneficiosGuardados(producto)[0] || "";

const PESO_ESTADO = { nuevo: 0, disponible: 1, agotado: 2 };

/** Nuevos primero, agotados siempre al final; dentro de cada grupo se respeta el orden de llegada. */
export const ordenarParaTienda = (productos) =>
  productos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => PESO_ESTADO[estadoTienda(a.p)] - PESO_ESTADO[estadoTienda(b.p)] || a.i - b.i)
    .map(({ p }) => p);

/** Lo que le falta a un jabón para verse completo en la tienda. Vacío = listo. */
export const faltaParaTienda = (producto) =>
  [
    fotosDe(producto).length === 0 && "foto",
    !String(producto?.descripcion || "").trim() && "descripción",
    !(producto?.beneficios || []).length && "beneficios",
    !(Number(producto?.precioVenta) > 0) && "precio",
  ].filter(Boolean);

/* ---------- Fotos ----------

   `fotos` es la lista ordenada del producto; la primera es la principal. Cada
   entrada es el id de un documento de `productos/{id}/imagenes` (fotos subidas
   desde el panel) o una URL (enlaces viejos o los ejemplos). El producto guarda
   además `miniatura`, la de la principal, para que el catálogo no tenga que
   leer ningún otro documento. */

export const esUrlFoto = (entrada) => /^(https?:|data:)/.test(String(entrada || ""));

/** Productos guardados antes de `fotos` usan `imagen` y `galeria`. */
export const fotosDe = (producto) => {
  if (Array.isArray(producto?.fotos) && producto.fotos.length) return producto.fotos;
  return [...new Set([producto?.imagen, ...(producto?.galeria || [])].filter(Boolean))];
};

/** Lo que muestra la tarjeta: la miniatura guardada o, si no hay, la primera URL. */
export const miniaturaDe = (producto) =>
  producto?.miniatura || fotosDe(producto).find(esUrlFoto) || "";

/** Fotos subidas de un diseño que ya no usa nadie tras guardarlo: las de la
    galería y las de referencia de cada color que quedaron fuera. Las URL no
    viven en Firestore y no se borran. */
export const fotosDisenoABorrar = (original, quedan) => {
  const siguen = new Set(quedan.filter(Boolean));
  return [...(original?.fotos || []), ...(original?.colores || []).map((c) => c?.foto)]
    .filter((f) => f && !esUrlFoto(f) && !siguen.has(f));
};

/* ---------- Portada de la tienda ---------- */

/** Valores con los que arranca la home si el documento aún no existe.
    La home nunca debe quedar en blanco por falta de configuración. */
export const PORTADA_POR_DEFECTO = {
  eyebrow: "100% NATURALES · HECHOS A MANO · INGREDIENTES SELECCIONADOS",
  marca: "jabonesg",
  subtitulo: "jabón hecho a mano, en lotes pequeños",
  parrafo:
    "Aceites vegetales, arcillas y aromas naturales. Cada barra se corta, se cura y se empaca una por una.",
  textoBoton: "Ver el catálogo",
  linkBoton: "#catalogo",
  textoBoton2: "Jabones para tu evento",
  linkBoton2: "#eventos",
  imagenData: "",
  imagenAlt: "",
  imagenPeso: 0,
};

/* ---------- Contacto de la tienda ---------- */

/** El número de WhatsApp viene de fábrica para que la tienda tenga contacto
    aunque el documento aún no exista. Instagram queda vacío hasta tener cuenta. */
export const CONTACTO_POR_DEFECTO = {
  whatsapp: "573113509187",
  instagram: "",
};

/* ---------- Mensajes de WhatsApp ---------- */

/** Plantillas de los mensajes que la tienda deja escritos en WhatsApp. Se
    editan en Panel → Contacto; una plantilla vacía usa la de aquí. */
export const MENSAJES_POR_DEFECTO = {
  agotado:
    "Hola 🌿 Vi que el *{jabon}* está agotado. ¿Me avisas cuando vuelva a estar disponible?",
  // Sale del recorrido de eventos. Un dato vacío borra su trozo de línea, así
  // que el mismo texto sirve para "Próximamente" (solo con {evento}).
  evento:
    "¡Hola, JabonesG! 🌿 Quiero cotizar recordatorios para mi *{evento}*.\nDiseño: *{diseno}*\nColor: {color} · Aroma: {aroma}\nPresentación: {presentacion}\nEtiqueta: “{etiqueta}”\nCantidad: {cantidad} · Total estimado: {total}\nAnticipo: {anticipo}\nFecha del evento: {fecha}\nNombre: {nombre}\nCiudad: ",
  general: "¡Hola, JabonesG! 🌿 Quiero información sobre sus jabones.",
  // El único camino de compra: carrito y WhatsApp. Sin datos de la clienta
  // quedan solo el saludo, la lista y el total; lo que llene va debajo.
  carrito: "Hola, quiero pedir:\n{lista}\nTotal: {total}\nNombre: {nombre}\nCiudad: {ciudad} · {entrega}\n{notas}",
};

/** Todas las variables de "Cotizar evento" vacías salvo el evento: así un
    botón que solo sabe el evento no deja "{diseno}" escrito en el mensaje. */
export const valoresSoloEvento = (evento) => ({
  evento,
  diseno: "",
  color: "",
  aroma: "",
  presentacion: "",
  etiqueta: "",
  cantidad: "",
  total: "",
  anticipo: "",
  fecha: "",
  nombre: "",
});

/** Plantillas guardadas con el texto anterior de "Cotizar evento" (sin
    {diseno}) no sirven para el recorrido: se usa la de fábrica. */
export const mensajesParaRecorrido = (mensajes) =>
  mensajes?.evento && !mensajes.evento.includes("{diseno}") ? { ...mensajes, evento: "" } : mensajes;

export const MENSAJES_WHATSAPP = [
  { id: "agotado", titulo: "Jabón agotado", variables: ["jabon"] },
  {
    id: "evento",
    titulo: "Cotizar evento",
    variables: [
      "evento",
      "diseno",
      "color",
      "aroma",
      "presentacion",
      "etiqueta",
      "cantidad",
      "total",
      "anticipo",
      "fecha",
      "nombre",
    ],
  },
  { id: "general", titulo: "Consulta general (botón flotante)", variables: [] },
  {
    id: "carrito",
    titulo: "Pedido del carrito",
    variables: ["lista", "total", "nombre", "ciudad", "entrega", "notas"],
  },
];

/** Datos de ejemplo para la vista previa del panel. */
export const EJEMPLO_MENSAJE = {
  jabon: "Jabón de avena y miel",
  cantidad: 2,
  total: 30000,
  evento: "Baby shower",
  diseno: "Osito dormilón",
  color: "Celeste",
  aroma: "Lavanda",
  presentacion: "Empacado listo para el evento",
  etiqueta: "Gracias por acompañarnos · Baby shower de Emilia",
  anticipo: "$145.000 (50%)",
  fecha: "sábado, 12 de diciembre de 2026",
  lista: listaPedido([{ nombre: "Jabón de avena y miel", cantidad: 2, precio: 15000 }]),
  nombre: "Laura",
  ciudad: "Valledupar",
  entrega: "Envío a domicilio",
  notas: "",
};

/** Arma el mensaje: plantilla guardada (o la de por defecto si está vacía) con
    las {variables} reemplazadas. Una variable desconocida queda tal cual.

    Un dato vacío no deja renglones a medias: en cada línea se quita el trozo
    (separado por " · ") que lo lleva, y si no queda nada se quita la línea.
    Así "Ciudad: {ciudad} · {entrega}" sin ciudad queda solo "Recoger en tienda". */
export const armarMensaje = (mensajes, id, valores = {}) => {
  const guardada = mensajes?.[id];
  const plantilla = guardada && guardada.trim() ? guardada : MENSAJES_POR_DEFECTO[id] || "";
  const vacia = (clave) => clave in valores && String(valores[clave] ?? "").trim() === "";
  const llenar = (texto) =>
    texto.replace(/\{(\w+)\}/g, (todo, clave) => (clave in valores ? String(valores[clave]) : todo));
  const lineas = [];
  for (const linea of plantilla.split("\n")) {
    const claves = [...linea.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    if (!claves.some(vacia)) {
      lineas.push(llenar(linea));
      continue;
    }
    const trozos = linea
      .split(" · ")
      .filter((t) => ![...t.matchAll(/\{(\w+)\}/g)].some((m) => vacia(m[1])));
    if (trozos.length) lineas.push(llenar(trozos.join(" · ")));
  }
  return lineas.join("\n");
};

/** Una línea por jabón para {lista}: "• 2 x Jabón de carbón — $30.000". */
export function listaPedido(lineas) {
  return lineas
    .map((l) => `• ${l.cantidad} x ${l.nombre} — ${money((Number(l.cantidad) || 0) * (Number(l.precio) || 0))}`)
    .join("\n");
}

/** Mensaje del carrito para WhatsApp. `lineas` son { nombre, cantidad, precio };
    los datos que la clienta dejó vacíos no dejan renglón. */
export const mensajeCarrito = (mensajes, lineas, datos = {}) =>
  armarMensaje(mensajes, "carrito", {
    lista: listaPedido(lineas),
    total: money(totalLineas(lineas)),
    nombre: datos.nombre || "",
    ciudad: datos.ciudad || "",
    entrega: datos.entrega || "",
    notas: datos.notas || "",
  });

/* ---------- Carrito y pedidos web ---------- */

export const ENTREGAS = ["Envío a domicilio", "Recoger en tienda"];

/** Largos máximos de lo que la clienta escribe; las reglas de Firestore
    exigen los mismos. */
export const LARGOS_PEDIDO = { nombre: 80, telefono: 30, ciudad: 60, entrega: 40, notas: 500 };
export const MAX_LINEAS_PEDIDO = 20;

export const DATOS_PEDIDO_VACIOS = { nombre: "", telefono: "", ciudad: "", entrega: "", notas: "" };

export const ESTADOS_PEDIDO_WEB = { nuevo: "Nuevo", vendido: "Vendido", descartado: "Descartado" };

export const totalLineas = (lineas) =>
  lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio) || 0), 0);

/* ---------- Cotizaciones de eventos (recorrido de la tienda) ---------- */

/** Largos máximos de lo que viaja en una cotización; las reglas de Firestore
    exigen los mismos. */
export const LARGOS_COTIZACION = {
  nombre: 80,
  telefono: 30,
  evento: 60,
  diseno: 80,
  idea: 300,
  color: 40,
  colorId: 80,
  aroma: 40,
  aromaId: 80,
  presentacion: 20,
  etiqueta: 60,
  fecha: 10,
  mensaje: 1500,
};
export const MAX_CANTIDAD_EVENTO = 10000;

/** Teléfono razonable: de 7 a 15 dígitos, con o sin espacios, guiones, paréntesis o +. */
export const telefonoValido = (texto) => {
  const t = String(texto || "").trim();
  const digitos = t.replace(/\D/g, "").length;
  return digitos >= 7 && digitos <= 15 && /^[\d\s()+-]+$/.test(t);
};

/** Testimonios de clientes. Arrancan vacíos: la sección no se muestra hasta
    que se cargue uno real desde el panel. */
export const MAX_TESTIMONIOS = 6;
export const TESTIMONIO_VACIO = { nombre: "", ciudad: "", texto: "" };

/* ---------- Eventos: pedidos de recordatorios ---------- */

export const ESTADOS_EVENTO = [
  "Cotizado",
  "Confirmado",
  "En producción",
  "Listo",
  "Entregado",
  "Cancelado",
];

/** Los que todavía piden trabajo o cobro. */
export const ESTADOS_EVENTO_ACTIVOS = ["Cotizado", "Confirmado", "En producción", "Listo"];

export const TIPOS_EVENTO = [
  "Matrimonio",
  "Bautizo",
  "Baby shower",
  "Primera comunión",
  "Cumpleaños",
  "Empresarial",
  "Otro",
];

export const METODOS_PAGO = ["Efectivo", "Nequi", "Daviplata", "Transferencia"];

export const PEDIDO_EVENTO_VACIO = {
  cliente: "",
  telefono: "",
  tipoEvento: TIPOS_EVENTO[0],
  fechaEvento: "",
  fechaEntrega: "",
  cantidad: "",
  // Aroma (uno) y colores (varios) del catálogo: ids y nombres del momento.
  // `aroma` y `colores` son el texto de antes (los pedidos viejos solo tienen
  // eso); `colores` lleva los nombres separados por coma.
  aromaId: "",
  aromaNombre: "",
  aroma: "",
  tamano: "",
  empaque: "",
  textoEtiqueta: "",
  colorIds: [],
  colorNombres: [],
  colores: "",
  precioUnitario: "",
  abonos: [],
  notas: "",
  anticipoRequerido: "",
  estado: ESTADOS_EVENTO[0],
};

export const TEXTO_PEDIDO_PEQUENO =
  "Para pedidos pequeños pagas el total al confirmar y empezamos la producción.";

/** Condiciones generales de eventos. Mínimo y anticipación valen para los
    diseños que no tienen los suyos; el anticipo se pide desde `umbralAnticipo`
    unidades. (`precios` y `empaques` son del esquema anterior: la tienda los
    usa hasta que el recorrido por pasos los reemplace.) */
export const CONFIG_EVENTOS_POR_DEFECTO = {
  precios: [],
  pedidoMinimo: 0,
  diasAnticipacion: 0,
  empaques: [],
  umbralAnticipo: 0,
  porcentajeAnticipo: 50,
  textoPedidoPequeno: TEXTO_PEDIDO_PEQUENO,
};

/* ---------- Eventos: tipos y diseños ---------- */

/** Un tipo "activo" se ofrece si tiene al menos un diseño activo; uno
    "próximamente" se muestra en la tienda pero lleva a WhatsApp. */
export const ESTADOS_TIPO_EVENTO = { activo: "Activo", proximamente: "Próximamente" };

export const TIPO_EVENTO_VACIO = { nombre: "", foto: "", estado: "activo" };

/** Las dos presentaciones con precio propio. */
export const PRESENTACIONES_EVENTO = [
  { id: "solo", texto: "Jabón solo (sin empaque)", corto: "Jabón solo" },
  { id: "empacado", texto: "Empacado listo para el evento", corto: "Empacado" },
];

export const DISENO_VACIO = {
  nombre: "",
  descripcion: "",
  tipos: [],
  colores: [],
  aromas: [],
  precios: { solo: [], empacado: [] },
  minimo: "",
  anticipacion: "",
  activo: true,
};

/** Precio por unidad en una lista de tramos: el más alto que la cantidad alcanza. */
export const precioEnTramos = (tramos, cantidad) => {
  const n = Number(cantidad) || 0;
  const validos = [...(tramos || [])]
    .filter((t) => Number(t.precio) > 0)
    .sort((a, b) => Number(a.desde) - Number(b.desde));
  const aplica = validos.filter((t) => n >= (Number(t.desde) || 0)).pop();
  return aplica ? Number(aplica.precio) : 0;
};

/** El precio más bajo de un diseño, entre sus dos presentaciones: "desde $X c/u". */
export const desdeDiseno = (diseno) => {
  const precios = PRESENTACIONES_EVENTO.flatMap((p) => diseno?.precios?.[p.id] || [])
    .map((t) => Number(t.precio))
    .filter((x) => x > 0);
  return precios.length ? Math.min(...precios) : 0;
};

/** Mínimo y anticipación del diseño; vacíos, los generales. */
export const condicionesDiseno = (diseno, config) => ({
  minimo: Number(diseno?.minimo) || Number(config?.pedidoMinimo) || 0,
  anticipacion: Number(diseno?.anticipacion) || Number(config?.diasAnticipacion) || 0,
});

/** Anticipo de un pedido: aplica desde el umbral configurado (0 = nunca). */
export const anticipoPedido = (config, cantidad, total) => {
  const umbral = Number(config?.umbralAnticipo) || 0;
  const porcentaje = Number(config?.porcentajeAnticipo) || 0;
  const aplica = umbral > 0 && porcentaje > 0 && (Number(cantidad) || 0) >= umbral;
  return { aplica, umbral, porcentaje, valor: aplica ? Math.round(((Number(total) || 0) * porcentaje) / 100) : 0 };
};

/** Texto de condiciones de pago que ve la clienta. */
export const textoAnticipo = (config, cantidad, total) => {
  const a = anticipoPedido(config, cantidad, total);
  if (a.aplica) {
    // Sin precio (idea propia o presentación sin tramos) no se anuncia "$ 0".
    const cuanto = a.valor > 0 ? `: ${money(a.valor)}` : " del total que te confirmemos";
    return `Para pedidos desde ${a.umbral} unidades pedimos el ${a.porcentaje}% de anticipo para iniciar la producción${cuanto}. El saldo se paga al entregar.`;
  }
  return String(config?.textoPedidoPequeno || "").trim() || TEXTO_PEDIDO_PEQUENO;
};

/** Anticipo de un pedido frente a sus abonos. `requerido` 0 = no pide anticipo. */
export const estadoAnticipo = (p) => {
  const requerido = Math.max(0, Number(p?.anticipoRequerido) || 0);
  const abonado = abonadoPedido(p);
  return { requerido, abonado, cubierto: abonado >= requerido, falta: Math.max(0, requerido - abonado) };
};

/** Una solicitud de la tienda como pedido en estado "Cotizado", con todo lo
    que la clienta eligió. Las notas guardan lo que no tiene campo propio. */
export const pedidoDesdeCotizacion = (c, catalogo = []) => {
  const presentacion = PRESENTACIONES_EVENTO.find((p) => p.id === c.presentacion);
  // Ids que mandó la tienda; una solicitud vieja (sin ids) se enlaza por nombre.
  const opciones = pedidoEventoADocumento(
    { aromaId: c.aromaId, aroma: c.aroma, colorIds: c.colorId ? [c.colorId] : [], colorNombres: c.color ? [c.color] : [] },
    catalogo,
  );
  return {
    ...PEDIDO_EVENTO_VACIO,
    cliente: c.nombre || "",
    telefono: c.telefono || "",
    tipoEvento: c.evento || PEDIDO_EVENTO_VACIO.tipoEvento,
    fechaEvento: c.fecha || "",
    cantidad: String(c.cantidad || ""),
    ...opciones,
    empaque: presentacion?.texto || "",
    textoEtiqueta: c.etiqueta || "",
    precioUnitario: String(c.precioUnitario || ""),
    anticipoRequerido: Number(c.anticipo) || 0,
    abonos: [],
    notas: [
      c.diseno && `Diseño: ${c.diseno}`,
      c.idea && `Idea de la clienta: ${c.idea}`,
      "Llegó por la tienda (cotización web).",
    ]
      .filter(Boolean)
      .join("\n"),
    diseno: c.diseno || "",
    disenoId: c.disenoId || "",
    cotizacionId: c.id,
    estado: "Cotizado",
  };
};

export const totalPedido = (p) =>
  (Number(p?.cantidad) || 0) * (Number(p?.precioUnitario) || 0);

export const abonadoPedido = (p) =>
  (p?.abonos || []).reduce((s, a) => s + (Number(a.monto) || 0), 0);

export const saldoPedido = (p) => Math.max(0, totalPedido(p) - abonadoPedido(p));

/** Precio por unidad según la cantidad: el tramo más alto que la cantidad alcanza. */
export const precioPorCantidad = (config, cantidad) => {
  const n = Number(cantidad) || 0;
  const tramos = [...(config?.precios || [])]
    .filter((t) => Number(t.precio) > 0)
    .sort((a, b) => Number(a.desde) - Number(b.desde));
  const aplica = tramos.filter((t) => n >= (Number(t.desde) || 0)).pop();
  return aplica ? Number(aplica.precio) : 0;
};

/** El precio más bajo de la tabla: lo que la tienda anuncia como "desde". */
export const precioDesde = (config) => {
  const precios = (config?.precios || []).map((t) => Number(t.precio)).filter((p) => p > 0);
  return precios.length ? Math.min(...precios) : 0;
};

/** Días que faltan para una fecha "AAAA-MM-DD" (negativo si ya pasó). */
export const diasHasta = (fechaISO) => {
  if (!fechaISO) return null;
  const [a, m, d] = String(fechaISO).split("-").map(Number);
  if (!a || !m || !d) return null;
  const hoy = new Date();
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((new Date(a, m - 1, d) - inicioHoy) / 86400000);
};

/** Secciones de la tienda a las que puede llevar un botón del hero. */
export const ENLACES_TIENDA = [
  { id: "#catalogo", etiqueta: "Catálogo" },
  { id: "#nosotros", etiqueta: "Por qué JabonesG" },
  { id: "#eventos", etiqueta: "Eventos" },
  { id: "#como-comprar", etiqueta: "Cómo comprar" },
  { id: "#contacto", etiqueta: "Contacto" },
];

/** "/catalogo" fue el valor por defecto antiguo y nunca existió como página:
    llevaba al inicio en vez de bajar al catálogo. */
export const normalizarEnlace = (valor, porDefecto) => {
  const v = String(valor || "").trim();
  if (!v) return porDefecto;
  return v === "/catalogo" ? "#catalogo" : v;
};

/** null si el enlace lleva a algún lado; si no, por qué no. */
export const problemaEnlace = (valor) => {
  const v = String(valor || "").trim();
  if (ENLACES_TIENDA.some((e) => e.id === v)) return null;
  if (/^https:\/\/[^\s/]+\.[^\s]+$/.test(v)) return null;
  if (!v) return "Elige una sección o pega un enlace.";
  return "Ese enlace no existe en la tienda. Elige una sección o pega uno que empiece por https://";
};

/** Largo sugerido del párrafo del hero, no impuesto. */
export const LARGO_PARRAFO_PORTADA = 160;

/* Las fotos de producto no van en el documento del producto: un catálogo que
   trae el base64 de cada foto en cada consulta se vuelve lento enseguida. Van en
   `productos/{id}/imagenes` y el producto guarda solo los ids y la miniatura
   principal (ver fotosDe). */
