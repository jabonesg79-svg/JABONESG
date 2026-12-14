import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase.js";
import { diaISO, hoyISO } from "./formato.js";
import {
  CONFIG_EVENTOS_POR_DEFECTO,
  CONTACTO_POR_DEFECTO,
  LARGOS_COTIZACION,
  MAX_CANTIDAD_EVENTO,
  MAX_TESTIMONIOS,
  MENSAJES_POR_DEFECTO,
  PORTADA_POR_DEFECTO,
} from "./dominio.js";
import { PESO_MAXIMO_GUARDADO } from "./imagenes.js";
import { aromasDeDiseno, coloresDeDiseno, decidirCreacion, idCatalogo, opcionesVenta } from "./catalogos.js";

const conId = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/* ---------- Productos ---------- */

export async function leerProductos() {
  const snap = await getDocs(collection(db, "productos"));
  return conId(snap).sort((a, b) => (b.creado || "").localeCompare(a.creado || ""));
}

/** Id para un producto que aún no existe: las fotos se suben antes que el
    producto y necesitan saber bajo qué documento van. */
export const nuevoIdProducto = () => doc(collection(db, "productos")).id;

export async function crearProducto(datos, id) {
  const payload = { ...datos, creado: hoyISO(), actualizado: hoyISO() };
  if (id) {
    await setDoc(doc(db, "productos", id), payload);
    return { id, ...payload };
  }
  const ref = await addDoc(collection(db, "productos"), payload);
  return { id: ref.id, ...payload };
}

export async function actualizarProducto(id, datos) {
  const payload = { ...datos, actualizado: hoyISO() };
  await updateDoc(doc(db, "productos", id), payload);
  return payload;
}

export async function borrarProducto(id) {
  await deleteDoc(doc(db, "productos", id));
}

/* ---------- Fotos de producto y de diseño ----------
   Una foto por documento en `{coleccion}/{id}/imagenes/{fotoId}`, con la
   versión grande y la miniatura. Nunca dentro del documento del jabón o del
   diseño. `coleccion` es "productos" (jabones) o "disenos" (eventos). */

/** Una promesa por foto: la misma se pide una sola vez por pestaña aunque la
    muestren la ficha y el panel. */
const fotosEnMemoria = new Map();

const refFoto = (productoId, fotoId, coleccion = "productos") =>
  doc(db, coleccion, productoId, "imagenes", fotoId);

/** Devuelve { grande, miniatura }, vacíos si la foto no existe o falla la lectura. */
export function leerFoto(productoId, fotoId, coleccion = "productos") {
  const clave = `${coleccion}/${productoId}/${fotoId}`;
  if (!fotosEnMemoria.has(clave)) {
    fotosEnMemoria.set(
      clave,
      getDoc(refFoto(productoId, fotoId, coleccion))
        .then((snap) => {
          const d = snap.exists() ? snap.data() : {};
          return { grande: d.grande || "", miniatura: d.miniatura || "" };
        })
        .catch((error) => {
          // Sin caché del fallo: el próximo intento vuelve a preguntar.
          fotosEnMemoria.delete(clave);
          console.error("[fotos] no se pudo leer", clave, error);
          return { grande: "", miniatura: "" };
        }),
    );
  }
  return fotosEnMemoria.get(clave);
}

/** Margen bajo el 1 MB por documento para nombres de campo y metadatos. */
const TOPE_DOCUMENTO_FOTO = 1000000;

export async function guardarFoto(
  productoId,
  { grande, miniatura, ancho, alto, pesoOriginal },
  coleccion = "productos",
) {
  const total = grande.length + miniatura.length;
  if (total > TOPE_DOCUMENTO_FOTO) {
    throw new Error(
      `La foto ocupa ${Math.round(total / 1024)} KB y el documento admite hasta ` +
        `${Math.round(TOPE_DOCUMENTO_FOTO / 1024)} KB.`,
    );
  }
  const ref = doc(collection(db, coleccion, productoId, "imagenes"));
  await setDoc(ref, { grande, miniatura, ancho, alto, pesoOriginal, creado: hoyISO() });
  fotosEnMemoria.set(`${coleccion}/${productoId}/${ref.id}`, Promise.resolve({ grande, miniatura }));
  return ref.id;
}

/** Borra sin frenar el flujo: si una falla queda huérfana, pero lo demás sigue. */
export async function borrarFotos(productoId, ids, coleccion = "productos") {
  await Promise.all(
    ids.map((id) => {
      fotosEnMemoria.delete(`${coleccion}/${productoId}/${id}`);
      return deleteDoc(refFoto(productoId, id, coleccion)).catch((e) =>
        console.error("[fotos] no se borró", productoId, id, e),
      );
    }),
  );
}

/* ---------- Ventas y facturas ---------- */

export async function leerVentas() {
  const snap = await getDocs(collection(db, "ventas"));
  return conId(snap).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
}

export async function leerFacturas() {
  const snap = await getDocs(collection(db, "facturas"));
  return conId(snap).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
}

/**
 * Registra una venta completa: una línea por producto, la factura que las agrupa,
 * y el descuento de stock. Todo en un batch para que no queden ventas sin factura
 * ni stock descontado dos veces si algo falla a mitad de camino.
 */
export async function registrarVenta({ carrito, formaPago, cliente, numeroFactura, descuento }) {
  const fecha = hoyISO();
  const ticket = `T-${Date.now().toString(36).toUpperCase()}`;
  const lote = writeBatch(db);

  // El descuento del comprobante se reparte entre las líneas según su peso,
  // para que las cifras por jabón sumen exactamente lo cobrado. La última
  // línea se lleva el redondeo.
  const subtotales = carrito.map(
    (i) => (Number(i.precioFinal ?? i.precioVenta) || 0) * (Number(i.cantidad) || 0),
  );
  const subtotal = subtotales.reduce((s, x) => s + x, 0);
  const montoDesc = Math.min(Math.max(0, Number(descuento?.monto) || 0), subtotal);
  let repartido = 0;
  const descuentoDe = (indice) => {
    if (!montoDesc || !subtotal) return 0;
    if (indice === carrito.length - 1) return montoDesc - repartido;
    const parte = Math.round((montoDesc * subtotales[indice]) / subtotal);
    repartido += parte;
    return parte;
  };

  const lineas = carrito.map((item, indice) => {
    const ref = doc(collection(db, "ventas"));
    const linea = {
      ticket,
      fecha,
      formaPago,
      productoId: item.id,
      codigo: item.codigo,
      nombre: item.nombre,
      // Línea y aroma como estaban guardados en el jabón: id y nombre.
      ...opcionesVenta(item),
      cantidad: Number(item.cantidad) || 0,
      precioVenta: Number(item.precioFinal ?? item.precioVenta) || 0,
      costoProduccion: Number(item.costoProduccion) || 0,
      descuento: descuentoDe(indice),
    };
    lote.set(ref, linea);
    return { id: ref.id, ...linea };
  });

  const total = subtotal - montoDesc;

  const facturaRef = doc(collection(db, "facturas"));
  const factura = {
    ticket,
    fecha,
    formaPago,
    numeroFactura,
    subtotal,
    ...(montoDesc
      ? { descuento: { tipo: descuento.tipo, valor: Number(descuento.valor) || 0, monto: montoDesc } }
      : {}),
    total,
    clienteNombre: cliente?.nombre || "",
    clienteTelefono: cliente?.telefono || "",
    estadoCredito: formaPago === "Crédito" ? "abierto" : "",
    items: lineas.map((l) => ({
      codigo: l.codigo,
      nombre: l.nombre,
      cantidad: l.cantidad,
      precioVenta: l.precioVenta,
    })),
  };
  lote.set(facturaRef, factura);

  for (const item of carrito) {
    const restante = Math.max(0, (Number(item.stock) || 0) - (Number(item.cantidad) || 0));
    lote.update(doc(db, "productos", item.id), { stock: restante, actualizado: fecha });
  }

  await lote.commit();

  return {
    ventas: lineas,
    factura: { id: facturaRef.id, ...factura },
    stockPorProducto: Object.fromEntries(
      carrito.map((i) => [i.id, Math.max(0, (Number(i.stock) || 0) - (Number(i.cantidad) || 0))]),
    ),
  };
}

/**
 * Anula un comprobante registrado por error. En un solo lote: marca el
 * comprobante y sus líneas como anulados (dejan de contar en las cifras) y
 * devuelve al stock lo vendido. Nada se borra, para que quede el rastro.
 *
 * `lineas` son las ventas del comprobante (mismo ticket). `idsProductos` son
 * los productos que todavía existen: actualizar uno borrado haría fallar el
 * lote entero, y a un jabón eliminado no hay a dónde devolverle stock.
 */
export async function anularComprobante({ factura, lineas, idsProductos, motivo }) {
  const fechaAnulacion = hoyISO();
  const lote = writeBatch(db);

  lote.update(doc(db, "facturas", factura.id), {
    anulada: true,
    motivoAnulacion: motivo,
    fechaAnulacion,
    // Un crédito anulado ya no se cobra.
    ...(factura.estadoCredito === "abierto" ? { estadoCredito: "anulado" } : {}),
  });

  const devuelto = {};
  for (const l of lineas) {
    lote.update(doc(db, "ventas", l.id), { anulada: true });
    if (l.productoId && idsProductos.has(l.productoId)) {
      devuelto[l.productoId] = (devuelto[l.productoId] || 0) + (Number(l.cantidad) || 0);
    }
  }
  for (const [id, cantidad] of Object.entries(devuelto)) {
    lote.update(doc(db, "productos", id), { stock: increment(cantidad), actualizado: fechaAnulacion });
  }

  await lote.commit();
  return { fechaAnulacion, devuelto };
}

export async function cerrarCredito(facturaId) {
  await updateDoc(doc(db, "facturas", facturaId), { estadoCredito: "pagado" });
}

/** Consecutivo simple: el mayor número existente + 1. */
export const siguienteNumeroFactura = (facturas) => {
  const mayor = facturas.reduce((max, f) => Math.max(max, Number(f.numeroFactura) || 0), 0);
  return mayor + 1;
};

export { query, orderBy };

/* ---------- Portada ---------- */

const PORTADA = ["configuracion", "portada"];
const CACHE = "jabonesg:portada:v2";

/* La portada lleva la imagen dentro, en base64. Guardarla en sessionStorage
   evita volver a traer ese peso en cada navegación interna de la pestaña.

   La caché caduca: sin caducidad, una pestaña que cargó la tienda antes de un
   cambio seguiría mostrando lo viejo para siempre, y parecería que el panel no
   guardó nada. Diez minutos cubren la navegación interna sin congelar la vista. */
const VIDA_CACHE = 10 * 60 * 1000;

const leerCache = () => {
  try {
    const guardado = sessionStorage.getItem(CACHE);
    if (!guardado) return null;
    const { datos, momento } = JSON.parse(guardado);
    if (Date.now() - momento > VIDA_CACHE) return null;
    return datos;
  } catch {
    return null;
  }
};

const escribirCache = (datos) => {
  try {
    sessionStorage.setItem(CACHE, JSON.stringify({ datos, momento: Date.now() }));
  } catch {
    // Cupo lleno o almacenamiento deshabilitado: seguimos sin caché.
  }
};

export const olvidarPortadaCacheada = () => {
  try {
    sessionStorage.removeItem(CACHE);
  } catch {
    // Nada que hacer: si no se puede escribir, tampoco había caché.
  }
};

/**
 * Lee la portada. Si el documento no existe, o si la lectura falla, devuelve
 * los valores por defecto: la home tiene que pintar algo siempre, incluso sin
 * configuración y sin conexión.
 *
 * `sinCache` fuerza la ida a Firestore. El panel siempre lo usa: quien está
 * editando tiene que ver lo que hay de verdad, nunca una copia guardada.
 */
export async function leerPortada({ sinCache = false } = {}) {
  if (!sinCache) {
    const cacheada = leerCache();
    if (cacheada) return cacheada;
  }

  try {
    const snap = await getDoc(doc(db, ...PORTADA));
    const datos = snap.exists()
      ? { ...PORTADA_POR_DEFECTO, ...snap.data() }
      : { ...PORTADA_POR_DEFECTO };
    escribirCache(datos);
    return datos;
  } catch (error) {
    console.error("[portada] no se pudo leer la configuración", error);
    return { ...PORTADA_POR_DEFECTO };
  }
}

/**
 * Guarda la portada y devuelve lo que realmente quedó en Firestore, releído
 * desde el servidor. Así el formulario refleja el documento, no la intención.
 *
 * Antes de escribir comprueba el tamaño del data URL. Si se pasa, aborta sin
 * tocar el documento: vale más conservar la imagen anterior que dejar la
 * portada a medias o reventar el límite de 1 MB por documento de Firestore.
 */
export async function guardarPortada(datos) {
  const imagenData = datos.imagenData || "";

  console.log(
    `[portada] guardando · imagenData ${Math.round(imagenData.length / 1024)} KB ` +
      `(${imagenData.length} caracteres) · tope ${Math.round(PESO_MAXIMO_GUARDADO / 1024)} KB`,
  );

  if (imagenData.length > PESO_MAXIMO_GUARDADO) {
    throw new Error(
      `La imagen ocupa ${Math.round(imagenData.length / 1024)} KB y el máximo son ` +
        `${Math.round(PESO_MAXIMO_GUARDADO / 1024)} KB. No se guardó nada: la portada ` +
        "conserva la imagen anterior.",
    );
  }

  const limpio = Object.fromEntries(
    Object.keys(PORTADA_POR_DEFECTO).map((clave) => [
      clave,
      datos[clave] ?? PORTADA_POR_DEFECTO[clave],
    ]),
  );
  limpio.imagenPeso = imagenData.length;

  await setDoc(doc(db, ...PORTADA), { ...limpio, actualizado: serverTimestamp() }, { merge: true });

  // Releer confirma que quedó escrito y deja la caché al día en un solo paso.
  olvidarPortadaCacheada();
  const confirmado = await leerPortada({ sinCache: true });
  console.log("[portada] guardado y releído desde Firestore", confirmado);
  return confirmado;
}

/* ---------- Contacto ---------- */

const CONTACTO = ["configuracion", "contacto"];

/** Igual que la portada: si falla o no existe, la tienda sigue con los valores
    por defecto y nunca se queda sin botón de WhatsApp. */
export async function leerContacto() {
  try {
    const snap = await getDoc(doc(db, ...CONTACTO));
    return snap.exists()
      ? { ...CONTACTO_POR_DEFECTO, mensajes: {}, ...snap.data() }
      : { ...CONTACTO_POR_DEFECTO, mensajes: {} };
  } catch (error) {
    console.error("[contacto] no se pudo leer la configuración", error);
    return { ...CONTACTO_POR_DEFECTO };
  }
}

export async function guardarContacto(datos) {
  const limpio = Object.fromEntries(
    Object.keys(CONTACTO_POR_DEFECTO).map((clave) => [clave, String(datos[clave] ?? "").trim()]),
  );
  // Las plantillas se guardan tal cual (los espacios y saltos son parte del
  // mensaje); solo una hecha de puros espacios queda vacía.
  limpio.mensajes = Object.fromEntries(
    Object.keys(MENSAJES_POR_DEFECTO).map((clave) => {
      const texto = String(datos.mensajes?.[clave] ?? "");
      return [clave, texto.trim() ? texto : ""];
    }),
  );
  await setDoc(doc(db, ...CONTACTO), { ...limpio, actualizado: serverTimestamp() }, { merge: true });
  return leerContacto();
}

/* ---------- Testimonios ---------- */

const TESTIMONIOS = ["configuracion", "testimonios"];

/** Solo los que tienen texto y nombre: uno a medio llenar no se publica. */
const limpiarTestimonios = (lista = []) =>
  lista
    .map((t) => ({
      nombre: String(t.nombre || "").trim(),
      ciudad: String(t.ciudad || "").trim(),
      texto: String(t.texto || "").trim(),
    }))
    .filter((t) => t.nombre && t.texto)
    .slice(0, MAX_TESTIMONIOS);

export async function leerTestimonios() {
  try {
    const snap = await getDoc(doc(db, ...TESTIMONIOS));
    return snap.exists() ? limpiarTestimonios(snap.data().lista) : [];
  } catch (error) {
    console.error("[testimonios] no se pudieron leer", error);
    return [];
  }
}

export async function guardarTestimonios(lista) {
  await setDoc(doc(db, ...TESTIMONIOS), {
    lista: limpiarTestimonios(lista),
    actualizado: serverTimestamp(),
  });
  return leerTestimonios();
}

/* ---------- Eventos ----------
   Pedidos de recordatorios: solo el panel los lee y escribe. La configuración
   (precios, mínimo, anticipación, empaques) la lee también la tienda. */

/** Si no se pueden leer (por ejemplo, reglas aún sin desplegar), el panel
    sigue funcionando con la lista vacía en vez de caerse entero. */
export async function leerPedidosEventos() {
  try {
    const snap = await getDocs(collection(db, "eventos"));
    return conId(snap);
  } catch (error) {
    console.error("[eventos] no se pudieron leer los pedidos", error);
    return [];
  }
}

/** Los números llegan del formulario como texto; los abonos, también. */
const limpiarPedido = (datos) => ({
  ...datos,
  cliente: String(datos.cliente || "").trim(),
  telefono: String(datos.telefono || "").trim(),
  cantidad: Number(datos.cantidad) || 0,
  precioUnitario: Number(datos.precioUnitario) || 0,
  anticipoRequerido: Math.max(0, Math.round(Number(datos.anticipoRequerido) || 0)),
  abonos: (datos.abonos || []).map((a) => ({
    fecha: a.fecha || diaISO(),
    monto: Number(a.monto) || 0,
    metodo: a.metodo || "",
  })),
});

export async function guardarPedidoEvento(datos, id) {
  const payload = { ...limpiarPedido(datos), actualizado: hoyISO() };
  delete payload.id;
  if (id) {
    await updateDoc(doc(db, "eventos", id), payload);
    return { id, ...payload };
  }
  payload.creado = hoyISO();
  const ref = await addDoc(collection(db, "eventos"), payload);
  return { id: ref.id, ...payload };
}

export async function borrarPedidoEvento(id) {
  await deleteDoc(doc(db, "eventos", id));
}

const CONFIG_EVENTOS = ["configuracion", "eventos"];

export async function leerConfigEventos() {
  try {
    const snap = await getDoc(doc(db, ...CONFIG_EVENTOS));
    return snap.exists()
      ? { ...CONFIG_EVENTOS_POR_DEFECTO, ...snap.data() }
      : { ...CONFIG_EVENTOS_POR_DEFECTO };
  } catch (error) {
    console.error("[eventos] no se pudo leer la configuración", error);
    return { ...CONFIG_EVENTOS_POR_DEFECTO };
  }
}

const limpiarTramos = (tramos) =>
  (tramos || [])
    .map((t) => ({ desde: Math.max(0, Math.floor(Number(t.desde) || 0)), precio: Math.round(Number(t.precio) || 0) }))
    .filter((t) => t.precio > 0)
    .sort((a, b) => a.desde - b.desde);

/** Guarda las condiciones generales. Se mezcla con lo guardado: precios y
    empaques del esquema anterior se conservan mientras la tienda los use. */
export async function guardarConfigEventos(datos) {
  const porcentaje = Math.round(Number(datos.porcentajeAnticipo));
  const limpio = {
    pedidoMinimo: Math.max(0, Math.floor(Number(datos.pedidoMinimo) || 0)),
    diasAnticipacion: Math.max(0, Math.floor(Number(datos.diasAnticipacion) || 0)),
    umbralAnticipo: Math.max(0, Math.floor(Number(datos.umbralAnticipo) || 0)),
    porcentajeAnticipo: Number.isFinite(porcentaje) ? Math.min(100, Math.max(0, porcentaje)) : 50,
    textoPedidoPequeno: String(datos.textoPedidoPequeno || "").trim(),
  };
  await setDoc(doc(db, ...CONFIG_EVENTOS), { ...limpio, actualizado: serverTimestamp() }, { merge: true });
  return leerConfigEventos();
}

/* ---------- Eventos: tipos y diseños ----------
   Lectura pública (los muestra el recorrido de la tienda); solo el admin
   escribe. Se ordenan por `orden`. */

const porOrden = (a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0);

export async function leerTiposEvento() {
  try {
    return conId(await getDocs(collection(db, "tiposEvento"))).sort(porOrden);
  } catch (error) {
    console.error("[eventos] no se pudieron leer los tipos", error);
    return [];
  }
}

export async function guardarTipoEvento(datos, id) {
  const limpio = {
    nombre: String(datos.nombre || "").trim(),
    foto: datos.foto || "",
    estado: datos.estado === "proximamente" ? "proximamente" : "activo",
    orden: Number(datos.orden) || 0,
    actualizado: hoyISO(),
  };
  if (id) {
    await setDoc(doc(db, "tiposEvento", id), limpio, { merge: true });
    return { id, ...limpio };
  }
  const ref = await addDoc(collection(db, "tiposEvento"), limpio);
  return { id: ref.id, ...limpio };
}

export async function borrarTipoEvento(id) {
  await deleteDoc(doc(db, "tiposEvento", id));
}

export async function leerDisenos() {
  try {
    return conId(await getDocs(collection(db, "disenos"))).sort(porOrden);
  } catch (error) {
    console.error("[eventos] no se pudieron leer los diseños", error);
    return [];
  }
}

/** Id reservado: las fotos de un diseño nuevo se suben antes que el diseño. */
export const nuevoIdDiseno = () => doc(collection(db, "disenos")).id;

/** Sin repetir el mismo color o aroma (por id o, si es viejo, por nombre). */
const unicosPorNombre = (lista) => {
  const vistos = new Set();
  return lista.filter((x) => {
    const k = x.id || x.nombre.toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};

const numeroOVacio = (v) => (String(v ?? "").trim() === "" ? null : Math.max(0, Math.floor(Number(v) || 0)));

export async function guardarDiseno(datos, id) {
  const limpio = {
    nombre: String(datos.nombre || "").trim(),
    descripcion: String(datos.descripcion || "").trim(),
    tipos: [...new Set(datos.tipos || [])],
    // Colores [{ id, nombre, hex, foto? }] y aromas [{ id, nombre }] del
    // catálogo, con el nombre del momento (ver lib/catalogos.js).
    colores: unicosPorNombre(coloresDeDiseno(datos)),
    aromas: unicosPorNombre(aromasDeDiseno(datos)),
    precios: { solo: limpiarTramos(datos.precios?.solo), empacado: limpiarTramos(datos.precios?.empacado) },
    // Vacío = usa el general.
    minimo: numeroOVacio(datos.minimo),
    anticipacion: numeroOVacio(datos.anticipacion),
    activo: datos.activo !== false,
    orden: Number(datos.orden) || 0,
    fotos: datos.fotos || [],
    miniatura: datos.miniatura || "",
    actualizado: hoyISO(),
  };
  await setDoc(doc(db, "disenos", id), limpio, { merge: true });
  return { id, ...limpio };
}

export async function actualizarDiseno(id, cambios) {
  await updateDoc(doc(db, "disenos", id), cambios);
  return cambios;
}

export async function borrarDiseno(id) {
  await deleteDoc(doc(db, "disenos", id));
}

/* ---------- Carrito de la tienda ---------- */

/**
 * Lee del servidor, uno por uno, los jabones del carrito: stock y precio al
 * día justo antes de mostrar el total o enviar. Devuelve { id: producto | null }
 * (null si el jabón ya no existe). Si falla la red, `null` en vez del mapa:
 * quien llama sigue con lo que ya tenía.
 */
export async function leerProductosPorId(ids) {
  try {
    const snaps = await Promise.all(
      ids.map((id) => getDoc(doc(db, "productos", id))),
    );
    return Object.fromEntries(
      snaps.map((s, i) => [ids[i], s.exists() ? { id: s.id, ...s.data() } : null]),
    );
  } catch (error) {
    console.error("[carrito] no se pudo revisar el stock", error);
    return null;
  }
}

/* ---------- Pedidos web ----------
   Lo que la clienta envía desde el carrito. El público solo crea; el panel
   los lee, los convierte en venta o los descarta. */

export async function crearPedidoWeb({ lineas, total, datos }) {
  const ref = await addDoc(collection(db, "pedidosWeb"), {
    lineas: lineas.map((l) => ({
      productoId: l.productoId,
      nombre: l.nombre,
      cantidad: Math.floor(Number(l.cantidad) || 0),
      precio: Math.round(Number(l.precio) || 0),
    })),
    // Las reglas exigen un entero.
    total: Math.round(Number(total) || 0),
    nombre: datos.nombre,
    telefono: datos.telefono,
    ciudad: datos.ciudad,
    entrega: datos.entrega,
    notas: datos.notas,
    estado: "nuevo",
    creado: serverTimestamp(),
  });
  return ref.id;
}

export async function leerPedidosWeb() {
  try {
    const snap = await getDocs(collection(db, "pedidosWeb"));
    return conId(snap)
      .map((p) => ({ ...p, creado: p.creado?.toDate ? p.creado.toDate().toISOString() : p.creado || "" }))
      .sort((a, b) => b.creado.localeCompare(a.creado));
  } catch (error) {
    console.error("[pedidos web] no se pudieron leer", error);
    return [];
  }
}

export async function actualizarPedidoWeb(id, cambios) {
  await updateDoc(doc(db, "pedidosWeb", id), cambios);
  return cambios;
}

/* ---------- Cotizaciones de eventos ----------
   Lo que la clienta arma en el recorrido de eventos. El público solo crea; el
   panel las lee y las convierte en pedido. Los campos y largos son los que
   exigen las reglas de Firestore (LARGOS_COTIZACION). */

const recortar = (v, max) => String(v ?? "").trim().slice(0, max);

export async function crearCotizacion(c) {
  const L = LARGOS_COTIZACION;
  const entero = (v) => Math.max(0, Math.round(Number(v) || 0));
  const ref = await addDoc(collection(db, "cotizaciones"), {
    nombre: recortar(c.nombre, L.nombre),
    telefono: recortar(c.telefono, L.telefono),
    evento: recortar(c.evento, L.evento),
    diseno: recortar(c.diseno, L.diseno),
    disenoId: recortar(c.disenoId, 40),
    idea: recortar(c.idea, L.idea),
    color: recortar(c.color, L.color),
    colorId: recortar(c.colorId, L.colorId),
    aroma: recortar(c.aroma, L.aroma),
    aromaId: recortar(c.aromaId, L.aromaId),
    presentacion: recortar(c.presentacion, L.presentacion),
    etiqueta: recortar(c.etiqueta, L.etiqueta),
    cantidad: Math.min(MAX_CANTIDAD_EVENTO, Math.max(1, entero(c.cantidad))),
    precioUnitario: entero(c.precioUnitario),
    total: entero(c.total),
    anticipo: entero(c.anticipo),
    fecha: recortar(c.fecha, L.fecha),
    mensaje: recortar(c.mensaje, L.mensaje),
    estado: "nueva",
    creado: serverTimestamp(),
  });
  return ref.id;
}

/** Solo el panel: las reglas no dejan leerlas al público. Sin reglas
    desplegadas devuelve la lista vacía y el panel sigue funcionando. */
export async function leerCotizaciones() {
  try {
    const snap = await getDocs(collection(db, "cotizaciones"));
    return conId(snap)
      .map((c) => ({ ...c, creado: c.creado?.toDate ? c.creado.toDate().toISOString() : c.creado || "" }))
      .sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
  } catch (error) {
    console.error("[cotizaciones] no se pudieron leer", error);
    return [];
  }
}

export async function actualizarCotizacion(id, cambios) {
  await updateDoc(doc(db, "cotizaciones", id), cambios);
  return cambios;
}

/** Crea el pedido y marca la solicitud como convertida en un solo lote: o
    pasan las dos cosas o ninguna (así un fallo no deja pedidos repetidos). */
export async function convertirCotizacion(pedido, cotizacionId) {
  const ref = doc(collection(db, "eventos"));
  const payload = { ...limpiarPedido(pedido), creado: hoyISO(), actualizado: hoyISO() };
  delete payload.id;
  const lote = writeBatch(db);
  lote.set(ref, payload);
  lote.update(doc(db, "cotizaciones", cotizacionId), { estado: "convertida", pedidoId: ref.id });
  await lote.commit();
  return { id: ref.id, ...payload };
}

/* ---------- Catálogos ----------
   Aromas, colores, presentaciones, líneas, tipos de piel y beneficios: un
   documento por elemento (ver lib/catalogos.js). Lectura pública (la tienda
   arma filtros y el recorrido de eventos con ellos); solo el admin escribe.
   Nunca se borra un elemento: se desactiva. Se lee la colección entera una
   vez y se filtra por tipo en el navegador.

   Para no duplicar entre dos equipos (cada uno con su lista en memoria), crear
   pregunta al servidor: busca el slug y escribe en un id fijo
   `${tipo}__${slug}` dentro de una transacción. */

export async function leerCatalogos() {
  return conId(await getDocs(collection(db, "catalogos")));
}

/** El elemento de ese tipo con ese slug en el servidor, o null. Dos
    igualdades no necesitan índice compuesto. */
async function buscarSlugEnServidor(tipo, slug) {
  const snap = await getDocs(query(collection(db, "catalogos"), where("tipo", "==", tipo), where("slug", "==", slug)));
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
}

/**
 * Crea un elemento sin duplicar. Devuelve { accion, item }:
 *   "crear"      se creó (activo).
 *   "reactivar"  ya existía inactivo: se activó.
 *   "duplicado"  ya existía activo: no se tocó nada.
 */
export async function crearItemCatalogo(datos) {
  const porSlug = await buscarSlugEnServidor(datos.tipo, datos.slug);
  const refFijo = doc(db, "catalogos", idCatalogo(datos.tipo, datos.slug));
  return runTransaction(db, async (tx) => {
    const fijo = await tx.get(refFijo);
    const decision = decidirCreacion({
      tipo: datos.tipo,
      slug: datos.slug,
      porSlug,
      enIdFijo: fijo.exists() ? { id: fijo.id, ...fijo.data() } : null,
    });
    if (decision.accion === "crear") {
      const ref = decision.id ? refFijo : doc(collection(db, "catalogos"));
      tx.set(ref, { ...datos, creado: serverTimestamp() });
      return { accion: "crear", item: { id: ref.id, ...datos, creado: hoyISO() } };
    }
    const actual = porSlug && porSlug.id === decision.id ? porSlug : { id: fijo.id, ...fijo.data() };
    if (decision.accion === "reactivar") {
      tx.update(doc(db, "catalogos", decision.id), { activo: true });
      return { accion: "reactivar", item: { ...actual, activo: true } };
    }
    return { accion: "duplicado", item: actual };
  });
}

/** Cambia un elemento. Si cambia el nombre, revisa en el servidor que el
    slug nuevo no lo tenga otro elemento del mismo tipo. */
export async function actualizarItemCatalogo(id, cambios, tipo) {
  if (cambios.slug && tipo) {
    const otro = await buscarSlugEnServidor(tipo, cambios.slug);
    if (otro && otro.id !== id) throw new Error(`Ya existe «${otro.nombre}».`);
  }
  await updateDoc(doc(db, "catalogos", id), cambios);
  return cambios;
}

/** Inserta lo confirmado en la importación, cada uno en su id fijo. En una
    transacción (de a 400): lo que otro equipo ya creó mientras tanto se salta,
    nunca se pisa. Devuelve solo lo creado. */
export async function crearItemsCatalogo(lista) {
  const creados = [];
  for (let i = 0; i < lista.length; i += 400) {
    const parte = lista.slice(i, i + 400).map((datos) => ({
      datos,
      ref: doc(db, "catalogos", idCatalogo(datos.tipo, datos.slug)),
    }));
    const nuevos = await runTransaction(db, async (tx) => {
      const snaps = await Promise.all(parte.map((x) => tx.get(x.ref)));
      const hechos = [];
      parte.forEach((x, j) => {
        if (snaps[j].exists()) return;
        tx.set(x.ref, { ...x.datos, creado: serverTimestamp() });
        hechos.push({ id: x.ref.id, ...x.datos, creado: hoyISO() });
      });
      return hechos;
    });
    creados.push(...nuevos);
  }
  return creados;
}

