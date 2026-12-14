import { PRESENTACIONES_ANTIGUAS } from "./catalogos.js";

/* Las listas que antes estaban escritas en el código. Solo las usa el botón
   "Importar lista actual" de Panel → Catálogos, una vez, para sembrar la
   colección `catalogos`. Nada más en la app debe leer de aquí: los
   formularios y la tienda leen el catálogo de Firestore. */

export const SEMILLA_CATALOGOS = {
  aroma: [
    "Lavanda",
    "Citronela",
    "Naranja dulce",
    "Menta",
    "Romero",
    "Coco",
    "Canela",
    "Eucalipto",
    "Rosas",
    "Sin aroma",
  ],
  // Los colores de los diseños de muestra del recorrido de eventos.
  color: [
    { nombre: "Rosa palo", hex: "#e8c4c0" },
    { nombre: "Celeste", hex: "#bcd3df" },
    { nombre: "Marfil", hex: "#f1e6d4" },
    { nombre: "Verde salvia", hex: "#b9c9b0" },
    { nombre: "Lila", hex: "#d6c8e0" },
  ],
  presentacion: Object.values(PRESENTACIONES_ANTIGUAS),
  linea: [
    "Glicerina",
    "Avena y miel",
    "Carbón activado",
    "Arcilla",
    "Aceite de oliva",
    "Exfoliante",
    "Infantil",
    "Obsequio",
  ],
  tipoPiel: ["Todo tipo de piel", "Piel seca", "Piel grasa", "Piel mixta", "Piel sensible"],
  beneficio: ["Hidratante", "Exfoliante", "Piel grasa", "Piel sensible", "Aromático"],
};
