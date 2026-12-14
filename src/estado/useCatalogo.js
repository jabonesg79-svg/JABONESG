import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  actualizarItemCatalogo,
  crearItemCatalogo,
  crearItemsCatalogo,
  leerCatalogos,
} from "../lib/datos.js";
import {
  HEX_POR_DEFECTO,
  activosDe,
  itemsDeTipo,
  limpiarNombre,
  problemaNombre,
  siguienteOrden,
  slugCatalogo,
  tipoCatalogo,
} from "../lib/catalogos.js";

/* Caché de `catalogos` compartida por toda la pestaña: una sola lectura de la
   colección entera, que cada componente filtra por tipo. Las escrituras del
   panel actualizan la caché en el acto, sin volver a leer. */

let estado = { todos: [], cargando: true, error: null };
let pedido = null;
const oyentes = new Set();

const emitir = (cambios) => {
  estado = { ...estado, ...cambios };
  oyentes.forEach((avisar) => avisar());
};

const suscribir = (avisar) => {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
};

const instantanea = () => estado;

/** Lee la colección (una vez por sesión salvo que se fuerce). Si falla
    (reglas sin desplegar, sin conexión), los formularios quedan vacíos pero
    la app sigue en pie, y el próximo llamado vuelve a intentar. */
export function cargarCatalogos(forzar = false) {
  if (pedido && !forzar) return pedido;
  emitir({ cargando: true });
  pedido = leerCatalogos()
    .then((todos) => emitir({ todos, cargando: false, error: null }))
    .catch((error) => {
      console.error("[catálogos] no se pudieron leer", error);
      // Sin caché del fallo: el próximo cargarCatalogos vuelve a preguntar.
      pedido = null;
      emitir({ cargando: false, error });
    });
  return pedido;
}

const ponerEnCache = (item) =>
  emitir({
    todos: estado.todos.some((i) => i.id === item.id)
      ? estado.todos.map((i) => (i.id === item.id ? { ...i, ...item } : i))
      : [...estado.todos, item],
  });

/** Todos los tipos, ya leídos (para la importación y validaciones). */
export const catalogoActual = () => estado.todos;

/**
 * Crea un elemento sin duplicar: el servidor decide (ver crearItemCatalogo).
 * Devuelve { accion: "crear" | "reactivar" | "duplicado", item }. Lanza un
 * Error si el nombre no sirve o no se pudo leer el catálogo.
 */
export async function crearEnCatalogo(tipo, nombre, extra) {
  // Sin la lista leída no se sabe el orden ni hay contra qué mostrar errores.
  await cargarCatalogos();
  if (estado.error) throw new Error("No se pudo leer el catálogo. Revisa la conexión y vuelve a intentar.");
  const limpio = limpiarNombre(nombre);
  // Solo la forma del nombre: el duplicado lo decide el servidor, no la
  // lista de esta pestaña (puede estar vieja).
  const problema = problemaNombre([], tipo, limpio);
  if (problema) throw new Error(problema);
  const resultado = await crearItemCatalogo({
    tipo,
    nombre: limpio,
    slug: slugCatalogo(limpio),
    activo: true,
    orden: siguienteOrden(estado.todos, tipo),
    ...(tipoCatalogo(tipo)?.conHex ? { extra: { hex: extra?.hex || HEX_POR_DEFECTO } } : {}),
  });
  ponerEnCache(resultado.item);
  return resultado;
}

/** Cambia un elemento (nombre, activo, orden, extra) y devuelve cómo quedó.
    Al renombrar, el slug se recalcula y se revisa en el servidor; los
    registros guardados no cambian. */
export async function cambiarEnCatalogo(id, cambios) {
  const anterior = estado.todos.find((i) => i.id === id);
  const limpio = { ...cambios };
  if ("nombre" in limpio) {
    limpio.nombre = limpiarNombre(limpio.nombre);
    limpio.slug = slugCatalogo(limpio.nombre);
  }
  await actualizarItemCatalogo(id, limpio, anterior?.tipo);
  const actual = { ...anterior, ...limpio, id };
  ponerEnCache(actual);
  return actual;
}

/** Inserta lo confirmado en la pantalla de importación (lo que otro equipo
    creó mientras tanto se salta) y relee la lista. */
export async function importarEnCatalogo(docs) {
  if (estado.error) throw new Error("No se pudo leer el catálogo. Revisa la conexión y vuelve a intentar.");
  const creados = await crearItemsCatalogo(docs);
  await cargarCatalogos(true);
  return creados;
}

/**
 * Elementos de un tipo: `items` (todos, para el panel) y `activos` (lo que
 * ofrecen los formularios), en el orden del panel.
 */
export function useCatalogo(tipo) {
  const actual = useSyncExternalStore(suscribir, instantanea, instantanea);
  useEffect(() => {
    cargarCatalogos();
  }, []);
  const items = useMemo(() => itemsDeTipo(actual.todos, tipo), [actual.todos, tipo]);
  const activos = useMemo(() => activosDe(items), [items]);
  return {
    items,
    activos,
    todos: actual.todos,
    cargando: actual.cargando,
    error: actual.error,
    recargar: () => cargarCatalogos(true),
  };
}
