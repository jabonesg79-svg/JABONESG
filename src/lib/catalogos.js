/* Catálogos editables: aromas, colores, presentaciones, líneas, tipos de piel
   y beneficios. Un documento por elemento en la colección `catalogos`:

     { tipo, nombre, slug, activo, orden, extra?, creado }

   Aquí solo va lógica pura (sin Firebase) para poder probarla con node:
   slug, orden, validación de duplicados, nombres guardados en registros viejos
   y el plan de "Importar lista actual". La lectura y escritura viven en
   datos.js y estado/useCatalogo.js. */

/** Los tipos de catálogo. Agregar uno nuevo es una línea aquí: el panel le
    crea su pestaña y el selector lo entiende sin más cambios. */
export const TIPOS_CATALOGO = [
  { id: "aroma", titulo: "Aromas", singular: "aroma" },
  { id: "color", titulo: "Colores", singular: "color", conHex: true },
  { id: "presentacion", titulo: "Presentaciones", singular: "presentación" },
  { id: "linea", titulo: "Líneas", singular: "línea" },
  { id: "tipoPiel", titulo: "Tipos de piel", singular: "tipo de piel" },
  { id: "beneficio", titulo: "Beneficios", singular: "beneficio" },
];

export const tipoCatalogo = (id) => TIPOS_CATALOGO.find((t) => t.id === id) || null;

/** Color por defecto de un color nuevo (crema de la marca). */
export const HEX_POR_DEFECTO = "#f2eae1";

export const hexValido = (hex) => /^#[0-9a-f]{6}$/i.test(String(hex || ""));

/** Los productos guardados antes del catálogo tienen en `presentacion` un id
    fijo. Solo sirve para leer esos registros viejos (y como semilla). */
export const PRESENTACIONES_ANTIGUAS = {
  barra: "Barra",
  mini: "Mini barra",
  kit: "Kit",
  liquido: "Jabón líquido",
};

/** "  Lavanda Francesa " → "lavanda-francesa". Sin tildes ni mayúsculas;
    lo que no es letra o número se vuelve un guion. Es la llave única dentro
    de cada tipo. */
export const slugCatalogo = (texto) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Nombre limpio: sin espacios de más. */
export const limpiarNombre = (texto) => String(texto ?? "").trim().replace(/\s+/g, " ");

const porOrden = (a, b) =>
  (Number(a.orden) || 0) - (Number(b.orden) || 0) ||
  String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");

/** Los elementos de un tipo, en el orden del panel. */
export const itemsDeTipo = (todos, tipo) => (todos || []).filter((i) => i.tipo === tipo).sort(porOrden);

export const activosDe = (items) => (items || []).filter((i) => i.activo !== false);

/** Orden para uno nuevo: al final de su tipo. */
export const siguienteOrden = (todos, tipo) =>
  itemsDeTipo(todos, tipo).reduce((max, i) => Math.max(max, (Number(i.orden) || 0) + 1), 0);

/**
 * Mueve `visibles[indice]` un `paso` (±1) dentro de lo que se ve (con un
 * filtro puesto) y devuelve la lista completa en su nuevo orden: lo oculto
 * conserva su lugar. Quien llama guarda `orden` = posición en esa lista.
 */
export const moverEnLista = (items, visibles, indice, paso) => {
  const destino = indice + paso;
  if (destino < 0 || destino >= visibles.length) return items;
  const nuevosVisibles = [...visibles];
  [nuevosVisibles[indice], nuevosVisibles[destino]] = [nuevosVisibles[destino], nuevosVisibles[indice]];
  const idsVisibles = new Set(visibles.map((v) => v.id));
  let k = 0;
  return items.map((i) => (idsVisibles.has(i.id) ? nuevosVisibles[k++] : i));
};

/** El elemento de ese tipo con el mismo slug, activo o no. */
export const buscarPorSlug = (todos, tipo, nombre) => {
  const s = slugCatalogo(nombre);
  if (!s) return null;
  return (todos || []).find((i) => i.tipo === tipo && (i.slug || slugCatalogo(i.nombre)) === s) || null;
};

/**
 * Antes de crear o renombrar: null si se puede, o el problema en palabras.
 * `excepto` es el id del que se está editando (puede conservar su slug).
 */
export const problemaNombre = (todos, tipo, nombre, excepto = null) => {
  const limpio = limpiarNombre(nombre);
  if (!limpio) return "Escribe un nombre.";
  if (!slugCatalogo(limpio)) return "El nombre necesita al menos una letra o un número.";
  if (limpio.length > 40) return "Máximo 40 caracteres.";
  const igual = buscarPorSlug(todos, tipo, limpio);
  if (igual && igual.id !== excepto) {
    return igual.activo === false
      ? `Ya existe «${igual.nombre}» (inactivo). Actívalo en vez de crear otro.`
      : `Ya existe «${igual.nombre}».`;
  }
  return null;
};

/**
 * Lo que guarda un formulario: el id del catálogo y el nombre en ese momento.
 * Un registro viejo sin id se enlaza por slug con lo que haya en el catálogo,
 * pero conserva el nombre que tenía guardado.
 */
export const vincularPorSlug = (todos, tipo, id, nombre) => {
  if (id) {
    const item = (todos || []).find((i) => i.id === id);
    return { id, nombre: limpiarNombre(nombre) || item?.nombre || "" };
  }
  const limpio = limpiarNombre(nombre);
  const item = limpio ? buscarPorSlug(todos, tipo, limpio) : null;
  return { id: item?.id || "", nombre: limpio || "" };
};

/** Lo elegido en una selección múltiple como [{ id, nombre }]. Con ids, van
    emparejados con sus nombres guardados; sin ids (registro viejo), cada
    nombre se enlaza por slug. */
export const seleccionGuardada = (todos, tipo, ids, nombres) => {
  const listaIds = ids || [];
  const listaNombres = nombres || [];
  if (listaIds.length) return listaIds.map((id, i) => vincularPorSlug(todos, tipo, id, listaNombres[i]));
  return listaNombres.map((n) => vincularPorSlug(todos, tipo, "", n)).filter((x) => x.nombre);
};

/* ---------- Nombres guardados en los registros ----------
   Cada registro guarda `xId` y `xNombre`. Los anteriores al catálogo solo
   tienen el texto suelto (`aroma`, `linea`...) o, en la presentación, un id
   fijo. Quien muestra un registro usa estas funciones, nunca el catálogo
   actual: renombrar un aroma no cambia lo que ya se vendió. */

/** Nombre guardado para `clave` ("aroma", "linea", "presentacion", "tipoPiel"). */
export const nombreGuardado = (registro, clave) => {
  if (!registro) return "";
  const nuevo = registro[`${clave}Nombre`];
  if (nuevo) return nuevo;
  if (clave === "presentacion") {
    const viejo = registro.presentacion;
    return PRESENTACIONES_ANTIGUAS[viejo] || viejo || "";
  }
  return registro[clave] || "";
};

/** Colores de un pedido de evento: los nombres nuevos o, si es viejo, el
    texto libre de `colores` como un solo nombre (no se adivina cómo partirlo). */
export const coloresGuardados = (registro) => {
  if (registro?.colorNombres?.length) return registro.colorNombres;
  const viejo = limpiarNombre(registro?.colores);
  return viejo ? [viejo] : [];
};

/** Beneficios guardados: los nombres nuevos o la lista vieja de textos. */
export const beneficiosGuardados = (registro) =>
  registro?.beneficiosNombres?.length ? registro.beneficiosNombres : registro?.beneficios || [];

/** ¿El producto tiene este beneficio del catálogo? Por id, o por slug si es viejo. */
export const tieneBeneficio = (producto, item) => {
  if ((producto?.beneficiosIds || []).includes(item.id)) return true;
  const s = item.slug || slugCatalogo(item.nombre);
  return beneficiosGuardados(producto).some((b) => slugCatalogo(b) === s);
};

/* ---------- Lo que guarda cada registro ---------- */

/** Opciones del catálogo que guarda un jabón. */
export const OPCIONES_JABON = ["linea", "aroma", "presentacion", "tipoPiel"];

/**
 * Lo que guarda un jabón de sus opciones: `${clave}Id`, `${clave}Nombre` (el
 * nombre del momento) y el texto de antes en `${clave}` (lo leen ventas y la
 * búsqueda). Un jabón viejo sin id se enlaza por nombre, sin cambiar su nombre.
 */
export const opcionesJabonADocumento = (form, todos) => {
  const datos = {};
  for (const clave of OPCIONES_JABON) {
    const v = vincularPorSlug(todos, clave, form[`${clave}Id`], nombreGuardado(form, clave));
    datos[`${clave}Id`] = v.id;
    datos[`${clave}Nombre`] = v.nombre;
    datos[clave] = v.nombre;
  }
  const beneficios = seleccionGuardada(todos, "beneficio", form.beneficiosIds, beneficiosGuardados(form));
  datos.beneficiosIds = beneficios.map((b) => b.id);
  datos.beneficiosNombres = beneficios.map((b) => b.nombre);
  datos.beneficios = datos.beneficiosNombres;
  return datos;
};

/** Línea y aroma que copia cada línea de venta desde el jabón, tal como
    estaban guardados en él al vender. */
export const opcionesVenta = (producto) => ({
  lineaId: producto?.lineaId || "",
  lineaNombre: nombreGuardado(producto, "linea"),
  linea: nombreGuardado(producto, "linea"),
  aromaId: producto?.aromaId || "",
  aromaNombre: nombreGuardado(producto, "aroma"),
  aroma: nombreGuardado(producto, "aroma"),
});

/**
 * Aroma y colores que guarda un pedido de evento. El aroma es uno; los
 * colores, varios (`colorIds` y `colorNombres` en paralelo, y en `colores` los
 * nombres separados por coma, como el texto libre de antes). Lo viejo sin id
 * se enlaza por nombre.
 */
export const pedidoEventoADocumento = (form, todos) => {
  const aroma = vincularPorSlug(todos, "aroma", form.aromaId, nombreGuardado(form, "aroma"));
  const colores = seleccionGuardada(todos, "color", form.colorIds, coloresGuardados(form));
  return {
    aromaId: aroma.id,
    aromaNombre: aroma.nombre,
    aroma: aroma.nombre,
    colorIds: colores.map((c) => c.id),
    colorNombres: colores.map((c) => c.nombre),
    colores: colores.map((c) => c.nombre).join(", "),
  };
};

/* ---------- Crear sin duplicar ----------
   Cada elemento nuevo usa un id fijo `${tipo}__${slug}`: dos equipos que crean
   "Lavanda" a la vez escriben el mismo documento en vez de dos. Uno renombrado
   conserva su id viejo, así que antes de crear también se busca por slug. */

export const idCatalogo = (tipo, nombre) => `${tipo}__${slugCatalogo(nombre)}`;

/**
 * Qué hacer al pedir crear un nombre con `slug`, según lo que hay en el
 * servidor:
 *   `porSlug`  el elemento del mismo tipo con ese slug (buscado), o null.
 *   `enIdFijo` el documento que ocupa `${tipo}__${slug}`, o null.
 * Devuelve { accion: "crear" | "reactivar" | "duplicado", id }. Al crear, `id`
 * es el fijo, o null si ese id lo tiene otro elemento (uno renombrado): se
 * crea con id automático.
 */
export const decidirCreacion = ({ tipo, slug, porSlug = null, enIdFijo = null }) => {
  const mismoSlug = enIdFijo && (enIdFijo.slug || slugCatalogo(enIdFijo.nombre)) === slug ? enIdFijo : null;
  const existente = porSlug || mismoSlug;
  if (existente) return { accion: existente.activo === false ? "reactivar" : "duplicado", id: existente.id };
  return { accion: "crear", id: enIdFijo ? null : `${tipo}__${slug}` };
};

/* ---------- Diseños de eventos ----------
   `colores`: [{ id, nombre, hex, foto? }] — `foto` es el id de una foto de
   referencia en `disenos/{id}/imagenes`. `aromas`: [{ id, nombre }]. Los
   diseños viejos tienen colores sin id y aromas como textos sueltos. */

export const coloresDeDiseno = (diseno) =>
  (diseno?.colores || [])
    .map((c) => ({
      id: c.id || "",
      nombre: limpiarNombre(c.nombre),
      hex: hexValido(c.hex) ? c.hex : "#ffffff",
      ...(c.foto ? { foto: c.foto } : {}),
    }))
    .filter((c) => c.nombre);

export const aromasDeDiseno = (diseno) =>
  (diseno?.aromas || [])
    .map((a) => (typeof a === "string" ? { id: "", nombre: limpiarNombre(a) } : { id: a?.id || "", nombre: limpiarNombre(a?.nombre) }))
    .filter((a) => a.nombre);

/** Lo que se elige en el paso "Color y aroma": lo marcado en el diseño que
    siga activo en el catálogo o, si no queda nada (o es idea propia), todo lo
    activo del catálogo. Lo que el catálogo no conoce (sin leer, o un diseño
    viejo sin enlace) se respeta. */
export const opcionesPaso = (delDiseno, catalogo, tipo) => {
  const vigentes = delDiseno.filter((x) => {
    const item = x.id
      ? (catalogo || []).find((i) => i.id === x.id)
      : buscarPorSlug(catalogo, tipo, x.nombre);
    return !item || item.activo !== false;
  });
  if (vigentes.length) return vigentes;
  return activosDe(itemsDeTipo(catalogo, tipo)).map((i) => ({
    id: i.id,
    nombre: i.nombre,
    ...(tipo === "color" ? { hex: hexValido(i.extra?.hex) ? i.extra.hex : "#ffffff" } : {}),
  }));
};

/* ---------- Importar lista actual ---------- */

/** Distancia de edición (Levenshtein) entre dos textos. */
export const distancia = (a, b) => {
  const x = String(a);
  const y = String(b);
  if (x === y) return 0;
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  let previa = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i += 1) {
    const actual = [i];
    for (let j = 1; j <= y.length; j += 1) {
      const costo = x[i - 1] === y[j - 1] ? 0 : 1;
      actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + costo);
    }
    previa = actual;
  }
  return previa[y.length];
};

/** Por debajo de este largo casi todo se parece: no se marcan posibles errores. */
const LARGO_MINIMO_PARECIDO = 4;

/** ¿Dos slugs distintos parecen el mismo escrito con un error? */
export const pareceTypo = (a, b) =>
  a !== b &&
  Math.min(a.length, b.length) >= LARGO_MINIMO_PARECIDO &&
  distancia(a, b) <= 2;

/**
 * Valores en uso en los datos, uno por aparición:
 *   { tipo, nombre, activo, hex? }
 * `activo` dice si el registro sigue vigente (producto publicado, diseño
 * activo, pedido en curso, solicitud nueva).
 */
export const usosDesdeDatos = ({
  productos = [],
  disenos = [],
  pedidosEventos = [],
  cotizaciones = [],
  estadosPedidoActivos = [],
}) => {
  const usos = [];
  const agregar = (tipo, nombre, activo, extra = {}) => {
    const limpio = limpiarNombre(nombre);
    if (limpio) usos.push({ tipo, nombre: limpio, activo: Boolean(activo), ...extra });
  };
  for (const p of productos) {
    const activo = p.publicado !== false;
    agregar("linea", nombreGuardado(p, "linea"), activo);
    agregar("aroma", nombreGuardado(p, "aroma"), activo);
    agregar("presentacion", nombreGuardado(p, "presentacion"), activo);
    agregar("tipoPiel", nombreGuardado(p, "tipoPiel"), activo);
    for (const b of beneficiosGuardados(p)) agregar("beneficio", b, activo);
  }
  for (const d of disenos) {
    const activo = d.activo !== false;
    for (const c of coloresDeDiseno(d)) agregar("color", c.nombre, activo, { hex: c.hex });
    for (const a of aromasDeDiseno(d)) agregar("aroma", a.nombre, activo);
  }
  for (const p of pedidosEventos) {
    const activo = estadosPedidoActivos.includes(p.estado);
    agregar("aroma", nombreGuardado(p, "aroma"), activo);
    for (const c of coloresGuardados(p)) agregar("color", c, activo);
  }
  for (const c of cotizaciones) {
    const activo = (c.estado || "nueva") === "nueva";
    agregar("aroma", c.aroma, activo);
    agregar("color", c.color, activo);
  }
  return usos;
};

/**
 * Plan de importación: un grupo por tipo + slug, con sus variantes de
 * escritura y cuántos registros usan cada una.
 *
 * - `semilla`: { tipo: [nombre | { nombre, hex }] } (la lista que estaba en el código).
 * - `usos`: ver usosDesdeDatos.
 * - `existentes`: lo que ya hay en `catalogos`.
 *
 * Cada grupo dice `estado`:
 *   "existe"   ya hay un elemento con ese slug: se salta (idempotente).
 *   "nuevo"    está en la semilla o lo usa algún registro vigente: se crea activo.
 *   "inactivo" solo aparece en datos viejos: se crea, pero inactivo.
 */
export const planImportacion = ({ semilla = {}, usos = [], existentes = [] }) => {
  const grupos = new Map();
  const grupo = (tipo, nombre) => {
    const slug = slugCatalogo(nombre);
    if (!slug) return null;
    const clave = `${tipo}:${slug}`;
    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, tipo, slug, variantes: [], usos: 0, usosActivos: 0, enSemilla: false, hex: "" });
    }
    return grupos.get(clave);
  };
  const variante = (g, nombre) => {
    let v = g.variantes.find((x) => x.nombre === nombre);
    if (!v) {
      v = { nombre, usos: 0, enSemilla: false };
      g.variantes.push(v);
    }
    return v;
  };

  for (const [tipo, lista] of Object.entries(semilla)) {
    for (const entrada of lista || []) {
      const nombre = limpiarNombre(typeof entrada === "string" ? entrada : entrada?.nombre);
      const g = grupo(tipo, nombre);
      if (!g) continue;
      g.enSemilla = true;
      variante(g, nombre).enSemilla = true;
      if (!g.hex && hexValido(entrada?.hex)) g.hex = entrada.hex;
    }
  }
  for (const u of usos) {
    const nombre = limpiarNombre(u.nombre);
    const g = grupo(u.tipo, nombre);
    if (!g) continue;
    g.usos += 1;
    if (u.activo) g.usosActivos += 1;
    variante(g, nombre).usos += 1;
    if (!g.hex && hexValido(u.hex)) g.hex = u.hex;
  }

  const lista = [...grupos.values()].map((g) => {
    const existente = buscarPorSlug(existentes, g.tipo, g.slug);
    // Sugerido: el de la semilla; si no hay, el más usado.
    const variantes = [...g.variantes].sort((a, b) => Number(b.enSemilla) - Number(a.enSemilla) || b.usos - a.usos);
    return {
      ...g,
      variantes,
      sugerido: variantes[0].nombre,
      existente: existente ? { id: existente.id, nombre: existente.nombre, activo: existente.activo !== false } : null,
      estado: existente ? "existe" : g.enSemilla || g.usosActivos > 0 ? "nuevo" : "inactivo",
      parecidos: [],
    };
  });

  // Posibles errores de tipeo: slugs distintos muy parecidos en el mismo tipo,
  // contra los demás candidatos y contra lo que ya está en el catálogo.
  for (const g of lista) {
    const otros = [
      ...lista.filter((o) => o.tipo === g.tipo && o.slug !== g.slug).map((o) => ({ slug: o.slug, nombre: o.sugerido })),
      ...(existentes || [])
        .filter((e) => e.tipo === g.tipo)
        .map((e) => ({ slug: e.slug || slugCatalogo(e.nombre), nombre: e.nombre })),
    ];
    const vistos = new Set();
    for (const o of otros) {
      if (o.slug !== g.slug && !vistos.has(o.slug) && pareceTypo(g.slug, o.slug)) {
        vistos.add(o.slug);
        g.parecidos.push(o.nombre);
      }
    }
  }

  const ordenTipo = (t) => {
    const i = TIPOS_CATALOGO.findIndex((x) => x.id === t);
    return i === -1 ? TIPOS_CATALOGO.length : i;
  };
  return lista.sort(
    (a, b) =>
      ordenTipo(a.tipo) - ordenTipo(b.tipo) ||
      Number(b.enSemilla) - Number(a.enSemilla) ||
      a.sugerido.localeCompare(b.sugerido, "es"),
  );
};

/**
 * Documentos a insertar al confirmar. `elecciones` es { clave: nombre } con
 * la variante que ganó en cada grupo (si falta, la sugerida). Lo que ya
 * existe se salta: correrlo dos veces no duplica. El orden sigue al último
 * de cada tipo.
 */
export const documentosImportacion = (plan, elecciones = {}, existentes = []) => {
  const siguiente = {};
  const docs = [];
  for (const g of plan) {
    if (g.estado === "existe" || buscarPorSlug(existentes, g.tipo, g.slug)) continue;
    if (docs.some((d) => d.tipo === g.tipo && d.slug === g.slug)) continue;
    if (!(g.tipo in siguiente)) siguiente[g.tipo] = siguienteOrden(existentes, g.tipo);
    const nombre = limpiarNombre(elecciones[g.clave]) || g.sugerido;
    docs.push({
      tipo: g.tipo,
      nombre,
      slug: g.slug,
      activo: g.estado !== "inactivo",
      orden: siguiente[g.tipo]++,
      ...(tipoCatalogo(g.tipo)?.conHex ? { extra: { hex: g.hex || HEX_POR_DEFECTO } } : {}),
    });
  }
  return docs;
};
