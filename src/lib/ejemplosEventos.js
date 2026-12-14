/* Diseños de recordatorio de muestra para ver el recorrido de eventos lleno
   mientras se desarrolla.

   Igual que los jabones de ejemplo: solo existen en `npm run dev`, cuando
   Firestore todavía no tiene ningún diseño, y nunca se escriben en Firestore.
   Se cuelgan del tipo de evento "Baby shower" real (o del primero activo).
   Colores y aromas van escritos en cada muestra, como los guardaría un
   diseño; la lista para elegir es el catálogo de Firestore. */

/** Ilustración de un jabón con forma, en lugar de una foto. */
const ilustracion = (fondo, jabon, figura) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'>` +
      `<rect width='400' height='400' fill='${fondo}'/>` +
      `<ellipse cx='200' cy='318' rx='120' ry='16' fill='#693709' opacity='.10'/>` +
      figura(jabon) +
      `</svg>`,
  )}`;

const osito = (c) =>
  `<circle cx='130' cy='120' r='42' fill='${c}'/><circle cx='270' cy='120' r='42' fill='${c}'/>` +
  `<circle cx='200' cy='200' r='110' fill='${c}'/>` +
  `<circle cx='165' cy='185' r='10' fill='#693709' opacity='.45'/><circle cx='235' cy='185' r='10' fill='#693709' opacity='.45'/>` +
  `<ellipse cx='200' cy='235' rx='32' ry='24' fill='#f8f4ef' opacity='.5'/>`;

const nube = (c) =>
  `<circle cx='140' cy='210' r='70' fill='${c}'/><circle cx='210' cy='170' r='85' fill='${c}'/>` +
  `<circle cx='275' cy='215' r='62' fill='${c}'/><rect x='110' y='210' width='200' height='70' rx='35' fill='${c}'/>`;

const pie = (c) =>
  `<ellipse cx='200' cy='225' rx='75' ry='100' fill='${c}'/>` +
  [[150, 105, 20], [185, 92, 18], [218, 94, 16], [246, 106, 14], [268, 126, 12]]
    .map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${c}'/>`)
    .join("");

const base = { activo: true, ejemplo: true, minimo: null, anticipacion: null };

const MUESTRAS = [
  {
    ...base,
    id: "ejemplo-diseno-1",
    nombre: "Osito dormilón",
    descripcion: "Osito de glicerina con relieve suave. Cabe en la palma de la mano y viene listo para regalar.",
    colores: [{ nombre: "Rosa palo", hex: "#e8c4c0" }, { nombre: "Celeste", hex: "#bcd3df" }, { nombre: "Marfil", hex: "#f1e6d4" }],
    aromas: ["Lavanda", "Coco", "Sin aroma"],
    precios: {
      solo: [{ desde: 1, precio: 4500 }, { desde: 50, precio: 4000 }],
      empacado: [{ desde: 1, precio: 6500 }, { desde: 50, precio: 5800 }],
    },
    figura: osito,
    fondos: ["#f2eae1", "#f8f4ef"],
  },
  {
    ...base,
    id: "ejemplo-diseno-2",
    nombre: "Nube de algodón",
    descripcion: "Nube esponjosa con acabado mate. Un detalle tierno para mesas de bienvenida.",
    colores: [{ nombre: "Celeste", hex: "#bcd3df" }, { nombre: "Lila", hex: "#d6c8e0" }, { nombre: "Marfil", hex: "#f1e6d4" }],
    aromas: ["Coco", "Rosas"],
    precios: {
      solo: [{ desde: 1, precio: 4000 }, { desde: 50, precio: 3500 }],
      empacado: [{ desde: 1, precio: 6000 }],
    },
    figura: nube,
    fondos: ["#f8f4ef"],
  },
  {
    ...base,
    id: "ejemplo-diseno-3",
    nombre: "Piecito",
    descripcion: "Huella de bebé en jabón de avena. Suave con la piel y con aroma delicado.",
    colores: [{ nombre: "Verde salvia", hex: "#b9c9b0" }, { nombre: "Rosa palo", hex: "#e8c4c0" }, { nombre: "Celeste", hex: "#bcd3df" }],
    aromas: ["Lavanda", "Naranja dulce", "Sin aroma"],
    precios: {
      solo: [{ desde: 1, precio: 3800 }],
      empacado: [{ desde: 1, precio: 5800 }, { desde: 80, precio: 5200 }],
    },
    figura: pie,
    fondos: ["#f2eae1"],
  },
];

/** Diseños de muestra con fotos, colgados del tipo de evento indicado. */
export function disenosDeEjemplo(tiposEvento) {
  const tipo =
    tiposEvento.find((t) => t.nombre === "Baby shower") ||
    tiposEvento.find((t) => t.estado !== "proximamente");
  const tipoId = tipo?.id || "ejemplo-baby-shower";
  return MUESTRAS.map(({ figura, fondos, ...d }, i) => {
    const fotos = d.colores.slice(0, 3).map((c, j) => ilustracion(fondos[j % fondos.length], c.hex, figura));
    return { ...d, tipos: [tipoId], orden: i, fotos, miniatura: fotos[0] };
  });
}

/** Si Firestore aún no tiene tipos de evento, uno de muestra para el paso 1. */
export const TIPO_EVENTO_EJEMPLO = { id: "ejemplo-baby-shower", nombre: "Baby shower", foto: "", estado: "activo" };
