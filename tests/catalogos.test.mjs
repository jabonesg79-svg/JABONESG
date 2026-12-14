import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activosDe,
  aromasDeDiseno,
  beneficiosGuardados,
  buscarPorSlug,
  coloresDeDiseno,
  coloresGuardados,
  decidirCreacion,
  distancia,
  documentosImportacion,
  idCatalogo,
  itemsDeTipo,
  moverEnLista,
  nombreGuardado,
  opcionesJabonADocumento,
  opcionesPaso,
  opcionesVenta,
  pareceTypo,
  pedidoEventoADocumento,
  planImportacion,
  problemaNombre,
  seleccionGuardada,
  siguienteOrden,
  slugCatalogo,
  tieneBeneficio,
  TIPOS_CATALOGO,
  usosDesdeDatos,
  vincularPorSlug,
} from "../src/lib/catalogos.js";
import { SEMILLA_CATALOGOS } from "../src/lib/semillaCatalogos.js";
import { fotosDisenoABorrar, pedidoDesdeCotizacion } from "../src/lib/dominio.js";

const item = (id, tipo, nombre, extra = {}) => ({
  id,
  tipo,
  nombre,
  slug: slugCatalogo(nombre),
  activo: true,
  orden: 0,
  ...extra,
});

/* ---------- slug ---------- */

test("slug: minúsculas, sin tildes, recortado y con guiones", () => {
  assert.equal(slugCatalogo("  Lavanda Francesa "), "lavanda-francesa");
  assert.equal(slugCatalogo("Jabón líquido"), "jabon-liquido");
  assert.equal(slugCatalogo("CARBÓN   activado"), "carbon-activado");
  assert.equal(slugCatalogo("Ñame & Miel!"), "name-miel");
});

test("slug: variantes de mayúsculas y espacios dan el mismo slug", () => {
  assert.equal(slugCatalogo("Lavanda"), slugCatalogo("lavanda"));
  assert.equal(slugCatalogo("LAVANDA "), "lavanda");
});

test("slug: vacío, nulo o solo signos da cadena vacía", () => {
  assert.equal(slugCatalogo(""), "");
  assert.equal(slugCatalogo(null), "");
  assert.equal(slugCatalogo(undefined), "");
  assert.equal(slugCatalogo(" --- "), "");
});

/* ---------- orden y filtros ---------- */

test("itemsDeTipo filtra por tipo y ordena por orden y luego nombre", () => {
  const todos = [
    item("1", "aroma", "Menta", { orden: 2 }),
    item("2", "color", "Lila", { orden: 0 }),
    item("3", "aroma", "Coco", { orden: 1 }),
    item("4", "aroma", "Anís", { orden: 1 }),
  ];
  assert.deepEqual(
    itemsDeTipo(todos, "aroma").map((i) => i.id),
    ["4", "3", "1"],
  );
  assert.deepEqual(itemsDeTipo(undefined, "aroma"), []);
});

test("activosDe deja fuera solo los activo=false", () => {
  const lista = [item("1", "aroma", "A"), item("2", "aroma", "B", { activo: false }), { id: "3", nombre: "C" }];
  assert.deepEqual(activosDe(lista).map((i) => i.id), ["1", "3"]);
});

test("siguienteOrden: 0 en un tipo vacío; si no, el mayor + 1", () => {
  assert.equal(siguienteOrden([], "aroma"), 0);
  const todos = [item("1", "aroma", "A", { orden: 4 }), item("2", "color", "B", { orden: 9 })];
  assert.equal(siguienteOrden(todos, "aroma"), 5);
});

test("moverEnLista: sin filtro intercambia vecinos", () => {
  const l = ["a", "b", "c"].map((id) => ({ id }));
  assert.deepEqual(moverEnLista(l, l, 1, -1).map((x) => x.id), ["b", "a", "c"]);
  assert.deepEqual(moverEnLista(l, l, 2, 1).map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(moverEnLista(l, l, 0, -1).map((x) => x.id), ["a", "b", "c"]);
});

test("moverEnLista: con filtro, lo oculto conserva su lugar", () => {
  const l = ["a", "x", "b", "c"].map((id) => ({ id }));
  const visibles = l.filter((i) => i.id !== "x");
  assert.deepEqual(moverEnLista(l, visibles, 1, -1).map((x) => x.id), ["b", "x", "a", "c"]);
});

/* ---------- validación de duplicados ---------- */

test("problemaNombre: vacío o sin letras", () => {
  assert.equal(problemaNombre([], "aroma", "   "), "Escribe un nombre.");
  assert.match(problemaNombre([], "aroma", "!!!"), /al menos una letra/);
  assert.match(problemaNombre([], "aroma", "x".repeat(41)), /40 caracteres/);
});

test("problemaNombre: slug duplicado dentro del tipo, activo o inactivo", () => {
  const todos = [item("1", "aroma", "Lavanda"), item("2", "aroma", "Coco", { activo: false })];
  assert.equal(problemaNombre(todos, "aroma", "LAVANDA "), "Ya existe «Lavanda».");
  assert.match(problemaNombre(todos, "aroma", "coco"), /inactivo/);
});

test("problemaNombre: el mismo slug en otro tipo sí se permite", () => {
  const todos = [item("1", "linea", "Exfoliante")];
  assert.equal(problemaNombre(todos, "beneficio", "Exfoliante"), null);
});

test("problemaNombre: al editar, el propio elemento no choca consigo mismo", () => {
  const todos = [item("1", "aroma", "Lavanda")];
  assert.equal(problemaNombre(todos, "aroma", "lavanda", "1"), null);
  assert.equal(problemaNombre(todos, "aroma", "lavanda", "2"), "Ya existe «Lavanda».");
});

test("buscarPorSlug usa el slug guardado o lo calcula si falta", () => {
  const todos = [{ id: "1", tipo: "aroma", nombre: "Naranja dulce" }];
  assert.equal(buscarPorSlug(todos, "aroma", "naranja  DULCE")?.id, "1");
  assert.equal(buscarPorSlug(todos, "aroma", ""), null);
  assert.equal(buscarPorSlug(todos, "color", "Naranja dulce"), null);
});

/* ---------- enlace de registros viejos ---------- */

test("vincularPorSlug: con id conserva el nombre guardado (no reescribe la historia)", () => {
  const todos = [item("a1", "aroma", "Lavanda francesa")];
  assert.deepEqual(vincularPorSlug(todos, "aroma", "a1", "Lavanda"), { id: "a1", nombre: "Lavanda" });
});

test("vincularPorSlug: con id y sin nombre toma el del catálogo", () => {
  const todos = [item("a1", "aroma", "Lavanda")];
  assert.deepEqual(vincularPorSlug(todos, "aroma", "a1", ""), { id: "a1", nombre: "Lavanda" });
});

test("vincularPorSlug: sin id enlaza por slug y conserva el texto viejo", () => {
  const todos = [item("a1", "aroma", "Lavanda")];
  assert.deepEqual(vincularPorSlug(todos, "aroma", "", " LAVANDA "), { id: "a1", nombre: "LAVANDA" });
});

test("vincularPorSlug: sin id ni coincidencia deja el id vacío", () => {
  assert.deepEqual(vincularPorSlug([], "aroma", "", "Vainilla"), { id: "", nombre: "Vainilla" });
  assert.deepEqual(vincularPorSlug([], "aroma", "", ""), { id: "", nombre: "" });
});

test("seleccionGuardada: ids emparejados con sus nombres guardados", () => {
  const todos = [item("b1", "beneficio", "Hidratante renombrado")];
  assert.deepEqual(seleccionGuardada(todos, "beneficio", ["b1"], ["Hidratante"]), [{ id: "b1", nombre: "Hidratante" }]);
});

test("seleccionGuardada: registro viejo sin ids se enlaza por slug", () => {
  const todos = [item("b1", "beneficio", "Hidratante")];
  assert.deepEqual(seleccionGuardada(todos, "beneficio", [], ["hidratante", "Raro", " "]), [
    { id: "b1", nombre: "hidratante" },
    { id: "", nombre: "Raro" },
  ]);
  assert.deepEqual(seleccionGuardada(todos, "beneficio", undefined, undefined), []);
});

/* ---------- nombres guardados (compatibilidad) ---------- */

test("nombreGuardado: prefiere xNombre sobre el campo viejo", () => {
  assert.equal(nombreGuardado({ aromaNombre: "Lavanda", aroma: "lavanda vieja" }, "aroma"), "Lavanda");
  assert.equal(nombreGuardado({ aroma: "Coco" }, "aroma"), "Coco");
  assert.equal(nombreGuardado({}, "linea"), "");
  assert.equal(nombreGuardado(null, "linea"), "");
});

test("nombreGuardado: presentación vieja por id fijo", () => {
  assert.equal(nombreGuardado({ presentacion: "barra" }, "presentacion"), "Barra");
  assert.equal(nombreGuardado({ presentacion: "mini" }, "presentacion"), "Mini barra");
  assert.equal(nombreGuardado({ presentacion: "kit" }, "presentacion"), "Kit");
  assert.equal(nombreGuardado({ presentacion: "liquido" }, "presentacion"), "Jabón líquido");
  assert.equal(nombreGuardado({ presentacion: "Barra grande" }, "presentacion"), "Barra grande");
  assert.equal(nombreGuardado({ presentacionNombre: "Pack x3", presentacion: "barra" }, "presentacion"), "Pack x3");
});

test("coloresGuardados: nombres nuevos o el texto libre viejo como un solo nombre", () => {
  assert.deepEqual(coloresGuardados({ colores: " Blanco y dorado " }), ["Blanco y dorado"]);
  assert.deepEqual(coloresGuardados({ colorNombres: ["Celeste", "Lila"], colores: "Celeste, Lila" }), ["Celeste", "Lila"]);
  assert.deepEqual(coloresGuardados({ colorNombres: [], colores: "" }), []);
  assert.deepEqual(coloresGuardados(undefined), []);
});

test("beneficiosGuardados y tieneBeneficio con registros nuevos y viejos", () => {
  const hidratante = item("b1", "beneficio", "Hidratante");
  const viejo = { beneficios: ["hidratante"] };
  const nuevo = { beneficiosIds: ["b1"], beneficiosNombres: ["Hidratante"], beneficios: ["Hidratante"] };
  assert.deepEqual(beneficiosGuardados(viejo), ["hidratante"]);
  assert.deepEqual(beneficiosGuardados(nuevo), ["Hidratante"]);
  assert.deepEqual(beneficiosGuardados(undefined), []);
  assert.equal(tieneBeneficio(viejo, hidratante), true);
  assert.equal(tieneBeneficio(nuevo, hidratante), true);
  assert.equal(tieneBeneficio({ beneficios: ["Exfoliante"] }, hidratante), false);
});

/* ---------- diseños ---------- */

test("coloresDeDiseno normaliza hex inválido y quita los sin nombre", () => {
  const d = { colores: [{ nombre: " Celeste ", hex: "#bcd3df" }, { nombre: "Raro", hex: "azul" }, { nombre: "", hex: "#000000" }] };
  assert.deepEqual(coloresDeDiseno(d), [
    { id: "", nombre: "Celeste", hex: "#bcd3df" },
    { id: "", nombre: "Raro", hex: "#ffffff" },
  ]);
  assert.deepEqual(coloresDeDiseno({ colores: [{ id: "c1", nombre: "Lila", hex: "#d6c8e0", foto: "f1" }] }), [
    { id: "c1", nombre: "Lila", hex: "#d6c8e0", foto: "f1" },
  ]);
});

test("aromasDeDiseno acepta textos viejos y objetos nuevos", () => {
  assert.deepEqual(aromasDeDiseno({ aromas: ["Coco", { id: "a2", nombre: "Menta" }, " ", null] }), [
    { id: "", nombre: "Coco" },
    { id: "a2", nombre: "Menta" },
  ]);
  assert.deepEqual(aromasDeDiseno(undefined), []);
});

test("opcionesPaso: lo del diseño manda; vacío, todo lo activo del catálogo", () => {
  const catalogo = [
    item("c1", "color", "Lila", { extra: { hex: "#d6c8e0" }, orden: 1 }),
    item("c2", "color", "Celeste", { extra: { hex: "#bcd3df" }, orden: 0 }),
    item("c3", "color", "Gris", { activo: false }),
    item("a1", "aroma", "Coco"),
  ];
  const propios = [{ id: "c1", nombre: "Lila", hex: "#d6c8e0" }];
  assert.deepEqual(opcionesPaso(propios, catalogo, "color"), propios);
  assert.deepEqual(opcionesPaso([], catalogo, "color"), [
    { id: "c2", nombre: "Celeste", hex: "#bcd3df" },
    { id: "c1", nombre: "Lila", hex: "#d6c8e0" },
  ]);
  assert.deepEqual(opcionesPaso([], catalogo, "aroma"), [{ id: "a1", nombre: "Coco" }]);
});

test("opcionesPaso: quita del diseño lo desactivado en el catálogo (por id o por slug)", () => {
  const catalogo = [
    item("c1", "color", "Lila", { extra: { hex: "#d6c8e0" } }),
    item("c3", "color", "Gris", { activo: false }),
  ];
  const delDiseno = [
    { id: "c1", nombre: "Lila", hex: "#d6c8e0" },
    { id: "c3", nombre: "Gris", hex: "#999999" },
    { id: "", nombre: "gris", hex: "#999999" },
    { id: "", nombre: "Dorado", hex: "#d4af37" },
  ];
  assert.deepEqual(
    opcionesPaso(delDiseno, catalogo, "color").map((c) => c.nombre),
    ["Lila", "Dorado"],
  );
});

test("opcionesPaso: si todo lo del diseño está inactivo, ofrece todo lo activo", () => {
  const catalogo = [item("c1", "color", "Lila", { extra: { hex: "#d6c8e0" } }), item("c3", "color", "Gris", { activo: false })];
  assert.deepEqual(opcionesPaso([{ id: "c3", nombre: "Gris", hex: "#999999" }], catalogo, "color"), [
    { id: "c1", nombre: "Lila", hex: "#d6c8e0" },
  ]);
});

test("opcionesPaso: sin catálogo leído respeta lo del diseño", () => {
  const delDiseno = [{ id: "c9", nombre: "Lila", hex: "#d6c8e0" }];
  assert.deepEqual(opcionesPaso(delDiseno, [], "color"), delDiseno);
  assert.deepEqual(opcionesPaso([], [], "aroma"), []);
});

/* ---------- crear sin duplicar ---------- */

test("idCatalogo: id fijo por tipo y slug", () => {
  assert.equal(idCatalogo("aroma", " Naranja Dulce "), "aroma__naranja-dulce");
  assert.equal(idCatalogo("tipoPiel", "Piel seca"), "tipoPiel__piel-seca");
});

test("decidirCreacion: nada con ese slug, se crea en el id fijo", () => {
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda" }), { accion: "crear", id: "aroma__lavanda" });
});

test("decidirCreacion: el slug existe inactivo, se reactiva ese", () => {
  const porSlug = item("viejo", "aroma", "Lavanda", { activo: false });
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda", porSlug }), { accion: "reactivar", id: "viejo" });
});

test("decidirCreacion: el slug existe activo, es duplicado", () => {
  const porSlug = item("x", "aroma", "Lavanda");
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda", porSlug }), { accion: "duplicado", id: "x" });
});

test("decidirCreacion: otro equipo acaba de escribir el id fijo con ese slug", () => {
  const enIdFijo = item("aroma__lavanda", "aroma", "Lavanda");
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda", enIdFijo }), {
    accion: "duplicado",
    id: "aroma__lavanda",
  });
  const inactivo = { ...enIdFijo, activo: false };
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda", enIdFijo: inactivo }), {
    accion: "reactivar",
    id: "aroma__lavanda",
  });
});

test("decidirCreacion: el id fijo lo tiene uno renombrado, se crea con id automático", () => {
  const renombrado = item("aroma__lavanda", "aroma", "Lavanda francesa");
  assert.deepEqual(decidirCreacion({ tipo: "aroma", slug: "lavanda", enIdFijo: renombrado }), { accion: "crear", id: null });
});

/* ---------- lo que guarda cada registro ---------- */

test("opcionesJabonADocumento: guarda id y nombre del momento, y el texto de antes", () => {
  const todos = [item("l1", "linea", "Glicerina renombrada"), item("b1", "beneficio", "Hidratante")];
  const form = {
    lineaId: "l1",
    lineaNombre: "Glicerina",
    aromaId: "",
    aromaNombre: "",
    aroma: "",
    beneficiosIds: ["b1"],
    beneficiosNombres: ["Hidratante"],
  };
  const d = opcionesJabonADocumento(form, todos);
  assert.equal(d.lineaId, "l1");
  assert.equal(d.lineaNombre, "Glicerina");
  assert.equal(d.linea, "Glicerina");
  assert.equal(d.aromaId, "");
  assert.equal(d.aroma, "");
  assert.deepEqual(d.beneficiosIds, ["b1"]);
  assert.deepEqual(d.beneficios, ["Hidratante"]);
});

test("opcionesJabonADocumento: jabón viejo se enlaza por slug sin cambiar su texto", () => {
  const todos = [
    item("a1", "aroma", "Lavanda"),
    item("p1", "presentacion", "Barra"),
    item("t1", "tipoPiel", "Piel seca"),
    item("b1", "beneficio", "Hidratante"),
  ];
  const viejo = { linea: "Cúrcuma", aroma: "lavanda", presentacion: "barra", tipoPiel: "Piel seca", beneficios: ["hidratante", "Raro"] };
  const d = opcionesJabonADocumento(viejo, todos);
  assert.deepEqual(
    [d.lineaId, d.lineaNombre, d.aromaId, d.aromaNombre, d.presentacionId, d.presentacionNombre, d.tipoPielId],
    ["", "Cúrcuma", "a1", "lavanda", "p1", "Barra", "t1"],
  );
  assert.deepEqual(d.beneficiosIds, ["b1", ""]);
  assert.deepEqual(d.beneficiosNombres, ["hidratante", "Raro"]);
});

test("opcionesVenta: copia línea y aroma del jabón con id y nombre", () => {
  assert.deepEqual(opcionesVenta({ lineaId: "l1", lineaNombre: "Glicerina", linea: "Glicerina", aromaId: "a1", aromaNombre: "Coco", aroma: "Coco" }), {
    lineaId: "l1",
    lineaNombre: "Glicerina",
    linea: "Glicerina",
    aromaId: "a1",
    aromaNombre: "Coco",
    aroma: "Coco",
  });
  assert.deepEqual(opcionesVenta({ linea: "Arcilla", aroma: "Menta" }), {
    lineaId: "",
    lineaNombre: "Arcilla",
    linea: "Arcilla",
    aromaId: "",
    aromaNombre: "Menta",
    aroma: "Menta",
  });
});

test("pedidoEventoADocumento: aroma uno, colores varios, legado en `colores` separado por coma", () => {
  const todos = [item("a1", "aroma", "Lavanda"), item("c1", "color", "Celeste"), item("c2", "color", "Lila")];
  const d = pedidoEventoADocumento(
    { aromaId: "a1", aromaNombre: "Lavanda", colorIds: ["c1", "c2"], colorNombres: ["Celeste", "Lila"] },
    todos,
  );
  assert.deepEqual(d, {
    aromaId: "a1",
    aromaNombre: "Lavanda",
    aroma: "Lavanda",
    colorIds: ["c1", "c2"],
    colorNombres: ["Celeste", "Lila"],
    colores: "Celeste, Lila",
  });
});

test("pedidoEventoADocumento: pedido viejo se enlaza por slug y conserva su texto", () => {
  const todos = [item("a1", "aroma", "Lavanda"), item("c1", "color", "Celeste")];
  assert.deepEqual(pedidoEventoADocumento({ aroma: "LAVANDA", colores: "celeste" }, todos), {
    aromaId: "a1",
    aromaNombre: "LAVANDA",
    aroma: "LAVANDA",
    colorIds: ["c1"],
    colorNombres: ["celeste"],
    colores: "celeste",
  });
  assert.deepEqual(pedidoEventoADocumento({ colores: "Blanco y dorado" }, todos).colorIds, [""]);
  assert.deepEqual(pedidoEventoADocumento({}, todos), {
    aromaId: "",
    aromaNombre: "",
    aroma: "",
    colorIds: [],
    colorNombres: [],
    colores: "",
  });
});

test("pedidoDesdeCotizacion: prefiere los ids de la tienda; sin ids, enlaza por nombre", () => {
  const todos = [item("aroma__lavanda", "aroma", "Lavanda"), item("color__celeste", "color", "Celeste")];
  const conIds = pedidoDesdeCotizacion(
    { id: "q1", nombre: "Ana", aroma: "Lavanda", aromaId: "aroma__lavanda", color: "Celeste", colorId: "color__celeste" },
    [],
  );
  assert.equal(conIds.aromaId, "aroma__lavanda");
  assert.deepEqual(conIds.colorIds, ["color__celeste"]);
  assert.deepEqual(conIds.colorNombres, ["Celeste"]);
  assert.equal(conIds.colores, "Celeste");
  const vieja = pedidoDesdeCotizacion({ id: "q2", nombre: "Bea", aroma: "lavanda", color: "celeste" }, todos);
  assert.equal(vieja.aromaId, "aroma__lavanda");
  assert.equal(vieja.aromaNombre, "lavanda");
  assert.deepEqual(vieja.colorIds, ["color__celeste"]);
  const sinNada = pedidoDesdeCotizacion({ id: "q3", nombre: "Cata" });
  assert.deepEqual([sinNada.aromaId, sinNada.colorIds, sinNada.colores], ["", [], ""]);
});

test("fotosDisenoABorrar: galería y referencias de color que ya no se usan; nunca URL", () => {
  const original = {
    fotos: ["g1", "g2", "https://x/foto.jpg"],
    colores: [{ nombre: "Lila", foto: "r1" }, { nombre: "Celeste", foto: "r2" }, { nombre: "Gris" }],
  };
  assert.deepEqual(fotosDisenoABorrar(original, ["g1", "r2", undefined]), ["g2", "r1"]);
  assert.deepEqual(fotosDisenoABorrar(original, []), ["g1", "g2", "r1", "r2"]);
  assert.deepEqual(fotosDisenoABorrar(null, ["g1"]), []);
});

/* ---------- typos ---------- */

test("distancia de edición", () => {
  assert.equal(distancia("lavanda", "lavanda"), 0);
  assert.equal(distancia("lavanda", "lavnda"), 1);
  assert.equal(distancia("lavanda", "labanda"), 1);
  assert.equal(distancia("", "abc"), 3);
  assert.equal(distancia("kitten", "sitting"), 3);
});

test("pareceTypo: distancia <= 2 entre slugs distintos de largo suficiente", () => {
  assert.equal(pareceTypo("lavanda", "lavnda"), true);
  assert.equal(pareceTypo("eucalipto", "eucaliptos"), true);
  assert.equal(pareceTypo("lavanda", "lavanda"), false);
  assert.equal(pareceTypo("kit", "kid"), false);
  assert.equal(pareceTypo("menta", "canela"), false);
});

/* ---------- plan de importación ---------- */

test("usosDesdeDatos recoge productos, diseños, pedidos y cotizaciones con su vigencia", () => {
  const usos = usosDesdeDatos({
    productos: [
      { linea: "Glicerina", aroma: "Lavanda", presentacion: "barra", tipoPiel: "Piel seca", beneficios: ["Hidratante"] },
      { aroma: "lavanda", publicado: false },
    ],
    disenos: [{ activo: false, colores: [{ nombre: "Celeste", hex: "#bcd3df" }], aromas: ["Coco"] }],
    pedidosEventos: [{ estado: "Entregado", aroma: "Menta", colores: "Blanco" }],
    cotizaciones: [{ estado: "nueva", aroma: "Rosas", color: "" }],
    estadosPedidoActivos: ["Cotizado"],
  });
  assert.deepEqual(usos, [
    { tipo: "linea", nombre: "Glicerina", activo: true },
    { tipo: "aroma", nombre: "Lavanda", activo: true },
    { tipo: "presentacion", nombre: "Barra", activo: true },
    { tipo: "tipoPiel", nombre: "Piel seca", activo: true },
    { tipo: "beneficio", nombre: "Hidratante", activo: true },
    { tipo: "aroma", nombre: "lavanda", activo: false },
    { tipo: "color", nombre: "Celeste", activo: false, hex: "#bcd3df" },
    { tipo: "aroma", nombre: "Coco", activo: false },
    { tipo: "aroma", nombre: "Menta", activo: false },
    { tipo: "color", nombre: "Blanco", activo: false },
    { tipo: "aroma", nombre: "Rosas", activo: true },
  ]);
});

test("plan: agrupa variantes por slug y cuenta usos por variante", () => {
  const plan = planImportacion({
    semilla: { aroma: ["Lavanda"] },
    usos: [
      { tipo: "aroma", nombre: "lavanda", activo: true },
      { tipo: "aroma", nombre: "LAVANDA ", activo: false },
      { tipo: "aroma", nombre: "lavanda", activo: false },
    ],
  });
  assert.equal(plan.length, 1);
  const g = plan[0];
  assert.equal(g.slug, "lavanda");
  assert.equal(g.usos, 3);
  assert.equal(g.usosActivos, 1);
  assert.equal(g.sugerido, "Lavanda");
  assert.deepEqual(
    g.variantes.map((v) => [v.nombre, v.usos, v.enSemilla]),
    [
      ["Lavanda", 0, true],
      ["lavanda", 2, false],
      ["LAVANDA", 1, false],
    ],
  );
  assert.equal(g.estado, "nuevo");
});

test("plan: sin semilla, sugiere la variante más usada", () => {
  const [g] = planImportacion({
    usos: [
      { tipo: "aroma", nombre: "vainilla", activo: true },
      { tipo: "aroma", nombre: "Vainilla", activo: true },
      { tipo: "aroma", nombre: "Vainilla", activo: true },
    ],
  });
  assert.equal(g.sugerido, "Vainilla");
});

test("plan: solo en datos viejos y sin uso vigente se marca inactivo", () => {
  const plan = planImportacion({
    semilla: { aroma: ["Coco"] },
    usos: [
      { tipo: "aroma", nombre: "Vainilla", activo: false },
      { tipo: "aroma", nombre: "Menta", activo: true },
    ],
  });
  const estado = Object.fromEntries(plan.map((g) => [g.slug, g.estado]));
  assert.deepEqual(estado, { coco: "nuevo", menta: "nuevo", vainilla: "inactivo" });
});

test("plan: lo que ya existe en catalogos se marca «existe»", () => {
  const existentes = [item("x1", "aroma", "Lavanda", { activo: false })];
  const [g] = planImportacion({ semilla: { aroma: ["lavanda"] }, existentes });
  assert.equal(g.estado, "existe");
  assert.deepEqual(g.existente, { id: "x1", nombre: "Lavanda", activo: false });
});

test("plan: marca posibles errores de tipeo contra candidatos y existentes", () => {
  const plan = planImportacion({
    semilla: { aroma: ["Lavanda", "Eucalipto"] },
    usos: [
      { tipo: "aroma", nombre: "Lavnda", activo: true },
      { tipo: "aroma", nombre: "Romero", activo: true },
    ],
    existentes: [item("x", "aroma", "Eucaliptos")],
  });
  const de = (slug) => plan.find((g) => g.slug === slug).parecidos;
  assert.deepEqual(de("lavnda"), ["Lavanda"]);
  assert.deepEqual(de("lavanda"), ["Lavnda"]);
  assert.deepEqual(de("eucalipto"), ["Eucaliptos"]);
  assert.deepEqual(de("romero"), []);
});

test("plan: un mismo slug en tipos distintos son grupos distintos", () => {
  const plan = planImportacion({ semilla: { linea: ["Exfoliante"], beneficio: ["Exfoliante"] } });
  assert.deepEqual(
    plan.map((g) => g.clave),
    ["linea:exfoliante", "beneficio:exfoliante"],
  );
});

test("documentos: orden secuencial tras el último existente, elección por grupo y hex de color", () => {
  const existentes = [item("x", "aroma", "Coco", { orden: 3 })];
  const plan = planImportacion({
    semilla: { aroma: ["Coco", "Lavanda", "Menta"], color: [{ nombre: "Celeste", hex: "#bcd3df" }] },
    usos: [
      { tipo: "aroma", nombre: "LAVANDA", activo: true },
      { tipo: "color", nombre: "Gris", activo: false },
    ],
    existentes,
  });
  const docs = documentosImportacion(plan, { "aroma:lavanda": "LAVANDA" }, existentes);
  assert.deepEqual(docs, [
    { tipo: "aroma", nombre: "LAVANDA", slug: "lavanda", activo: true, orden: 4 },
    { tipo: "aroma", nombre: "Menta", slug: "menta", activo: true, orden: 5 },
    { tipo: "color", nombre: "Celeste", slug: "celeste", activo: true, orden: 0, extra: { hex: "#bcd3df" } },
    { tipo: "color", nombre: "Gris", slug: "gris", activo: false, orden: 1, extra: { hex: "#f2eae1" } },
  ]);
});

test("importar es idempotente: con lo insertado como existente, la segunda vez no inserta nada", () => {
  const semilla = SEMILLA_CATALOGOS;
  const usos = [{ tipo: "aroma", nombre: "lavanda ", activo: true }];
  const primera = documentosImportacion(planImportacion({ semilla, usos }), {}, []);
  assert.ok(primera.length > 0);
  const guardados = primera.map((d, i) => ({ id: `id${i}`, ...d }));
  const plan2 = planImportacion({ semilla, usos, existentes: guardados });
  assert.ok(plan2.every((g) => g.estado === "existe"));
  assert.deepEqual(documentosImportacion(plan2, {}, guardados), []);
});

test("importar: la semilla no trae slugs repetidos dentro de un tipo", () => {
  for (const [tipo, lista] of Object.entries(SEMILLA_CATALOGOS)) {
    const slugs = lista.map((x) => slugCatalogo(typeof x === "string" ? x : x.nombre));
    assert.equal(new Set(slugs).size, slugs.length, tipo);
    assert.ok(TIPOS_CATALOGO.some((t) => t.id === tipo), `tipo desconocido ${tipo}`);
  }
});
