import { test } from "node:test";
import assert from "node:assert/strict";
import { enlaceWhatsApp, money } from "../src/lib/formato.js";
import {
  armarMensaje,
  AVISO_BENEFICIO_CORTO,
  contadorBeneficioCorto,
  LARGO_BENEFICIO_CORTO,
  LARGO_BENEFICIO_CORTO_ANTERIOR,
  lemaBeneficioCorto,
  lineaTarjeta,
  listaPedido,
  mensajeCarrito,
  MENSAJES_POR_DEFECTO,
  MENSAJES_WHATSAPP,
  sinPalabraCortada,
} from "../src/lib/dominio.js";

/* ---------- precio ---------- */

test("money: pesos sin espacio entre el signo y la cifra", () => {
  assert.equal(money(8000), "$8.000");
  assert.equal(money(24000), "$24.000");
  assert.equal(money(1234567), "$1.234.567");
});

test("money: cero, vacío o texto no numérico dan $0", () => {
  assert.equal(money(0), "$0");
  assert.equal(money(""), "$0");
  assert.equal(money(null), "$0");
  assert.equal(money("abc"), "$0");
});

test("money: negativos conservan el signo y tampoco llevan espacio", () => {
  assert.equal(money(-8000), "-$8.000");
});

test("money: redondea a pesos enteros", () => {
  assert.equal(money(7999.6), "$8.000");
});

/* ---------- mensaje del carrito ---------- */

const PEDIDO = [
  { nombre: "Jabón de arroz", cantidad: 2, precio: 8000 },
  { nombre: "Cúrcuma", cantidad: 1, precio: 8000 },
];

test("mensajeCarrito: sin datos de la clienta queda exacto al del requerimiento", () => {
  assert.equal(
    mensajeCarrito({}, PEDIDO),
    "Hola, quiero pedir:\n• 2 x Jabón de arroz — $16.000\n• 1 x Cúrcuma — $8.000\nTotal: $24.000",
  );
});

test("mensajeCarrito: datos vacíos o en blanco no dejan renglones a medias", () => {
  const datos = { nombre: "  ", telefono: "", ciudad: "", entrega: "", notas: "" };
  assert.equal(mensajeCarrito({}, PEDIDO, datos), mensajeCarrito({}, PEDIDO));
});

test("mensajeCarrito: los datos que sí llenó van después del total", () => {
  const texto = mensajeCarrito({}, PEDIDO, {
    nombre: "Laura",
    ciudad: "Valledupar",
    entrega: "Envío a domicilio",
    notas: "Es un regalo",
  });
  assert.equal(
    texto,
    "Hola, quiero pedir:\n• 2 x Jabón de arroz — $16.000\n• 1 x Cúrcuma — $8.000\nTotal: $24.000\n" +
      "Nombre: Laura\nCiudad: Valledupar · Envío a domicilio\nEs un regalo",
  );
});

test("mensajeCarrito: sin ciudad, la entrega queda sola en su renglón", () => {
  const texto = mensajeCarrito({}, PEDIDO, { entrega: "Recoger en tienda" });
  assert.match(texto, /\nTotal: \$24\.000\nRecoger en tienda$/);
});

test("mensajeCarrito: una plantilla guardada en el panel manda sobre la de fábrica", () => {
  const texto = mensajeCarrito({ carrito: "Pedido:\n{lista}\n= {total}" }, PEDIDO);
  assert.equal(texto, "Pedido:\n• 2 x Jabón de arroz — $16.000\n• 1 x Cúrcuma — $8.000\n= $24.000");
});

test("mensajeCarrito: plantilla guardada en blanco usa la de fábrica", () => {
  assert.equal(mensajeCarrito({ carrito: "   " }, PEDIDO), mensajeCarrito({}, PEDIDO));
});

test("mensajeCarrito: cantidades y precios que llegan como texto se suman bien", () => {
  const texto = mensajeCarrito({}, [{ nombre: "Avena", cantidad: "3", precio: "12000" }]);
  assert.equal(texto, "Hola, quiero pedir:\n• 3 x Avena — $36.000\nTotal: $36.000");
});

test("mensajeCarrito: carrito vacío solo deja el saludo y el total en cero", () => {
  assert.equal(mensajeCarrito({}, []), "Hola, quiero pedir:\nTotal: $0");
});

test("listaPedido: una línea por jabón, con x y el subtotal sin espacio", () => {
  assert.equal(listaPedido(PEDIDO), "• 2 x Jabón de arroz — $16.000\n• 1 x Cúrcuma — $8.000");
  assert.equal(listaPedido([]), "");
});

test("mensajeCarrito: el enlace a WhatsApp lleva el mensaje codificado", () => {
  const enlace = enlaceWhatsApp("3113509187", mensajeCarrito({}, PEDIDO));
  assert.ok(enlace.startsWith("https://wa.me/573113509187?text="));
  const texto = decodeURIComponent(enlace.split("?text=")[1]);
  assert.equal(texto, mensajeCarrito({}, PEDIDO));
  // Saltos de línea, viñetas y signos viajan codificados, nunca crudos.
  assert.ok(!/[\n•$ ]/.test(enlace.split("?text=")[1]));
});

/* ---------- un solo camino de compra ---------- */

test("plantillas: ya no existe la de pedir un jabón suelto por WhatsApp", () => {
  assert.equal("pedido" in MENSAJES_POR_DEFECTO, false);
  assert.equal(MENSAJES_WHATSAPP.some((m) => m.id === "pedido"), false);
});

test("plantillas: el botón flotante es para preguntar, no para pedir", () => {
  const texto = armarMensaje({}, "general");
  assert.ok(texto.length > 0);
  assert.doesNotMatch(texto, /pedir|pedido/i);
});

/* ---------- línea de la tarjeta ---------- */

test("sinPalabraCortada: texto corto queda igual", () => {
  assert.equal(sinPalabraCortada("Exfoliante suave", 80), "Exfoliante suave");
  assert.equal(sinPalabraCortada("  Hidrata  ", 80), "Hidrata");
});

test("sinPalabraCortada: texto que llegó al tope pierde la palabra cortada y lleva puntos suspensivos", () => {
  const cortado = "Delicado con tú piel dando luminosidad, suavidad con un delicado aroma a vainill";
  assert.equal(cortado.length, 80);
  assert.equal(
    sinPalabraCortada(cortado, 80),
    "Delicado con tú piel dando luminosidad, suavidad con un delicado aroma a…",
  );
});

test("sinPalabraCortada: al recortar no deja una coma colgando antes de los puntos", () => {
  assert.equal(sinPalabraCortada("Uno dos, tres", 13), "Uno dos…");
});

test("sinPalabraCortada: texto en el tope que termina en punto está completo", () => {
  const completo = `${"a ".repeat(39)}b.`;
  assert.equal(completo.length, 80);
  assert.equal(sinPalabraCortada(completo, 80), completo);
});

test("sinPalabraCortada: una sola palabra larga no se vacía", () => {
  assert.equal(sinPalabraCortada("x".repeat(80), 80), "x".repeat(80));
});

test("sinPalabraCortada: vacío o nulo da cadena vacía", () => {
  assert.equal(sinPalabraCortada("", 80), "");
  assert.equal(sinPalabraCortada(null, 80), "");
  assert.equal(sinPalabraCortada(undefined, 80), "");
});

test("lineaTarjeta: usa el beneficio corto", () => {
  assert.equal(
    lineaTarjeta({ beneficioCorto: "Exfoliante suave", beneficios: ["Piel grasa"], aroma: "Rosas" }),
    "Exfoliante suave",
  );
});

test("lineaTarjeta: beneficio corto cortado por el tope de Inventario no termina a media palabra", () => {
  const p = {
    beneficioCorto: "Delicado con tú piel dando luminosidad, suavidad con un delicado aroma a vainill",
    aroma: "Canela",
  };
  assert.equal(LARGO_BENEFICIO_CORTO_ANTERIOR, 80);
  assert.equal(p.beneficioCorto.length, LARGO_BENEFICIO_CORTO_ANTERIOR);
  assert.doesNotMatch(lineaTarjeta(p), /vainill/);
  assert.match(lineaTarjeta(p), /aroma a…$/);
});

test("lineaTarjeta: sin beneficio corto, el primer beneficio del catálogo", () => {
  assert.equal(
    lineaTarjeta({
      beneficioCorto: "",
      beneficiosNombres: ["Hidratante", "Exfoliante"],
      beneficios: ["Viejo"],
      aroma: "Rosas",
      aromaNombre: "Rosas",
    }),
    "Hidratante",
  );
  assert.equal(
    lineaTarjeta({ beneficioCorto: "  ", beneficios: ["Piel sensible", "Piel grasa"], aroma: "Lavanda" }),
    "Piel sensible",
  );
});

test("lineaTarjeta: nunca muestra el aroma (Cúrcuma sin beneficios queda vacía)", () => {
  const curcuma = { nombre: "Cúrcuma", beneficioCorto: "", beneficios: [], aroma: "Naranja dulce", aromaNombre: "Naranja dulce" };
  assert.equal(lineaTarjeta(curcuma), "");
});

test("lineaTarjeta: producto nulo o sin campos da cadena vacía", () => {
  assert.equal(lineaTarjeta(null), "");
  assert.equal(lineaTarjeta({}), "");
});

/* ---------- tope del beneficio corto (90) y textos viejos cortados en 80 ---------- */

test("LARGO_BENEFICIO_CORTO: el tope de Inventario es 90 y el aviso empieza pasado 70", () => {
  assert.equal(LARGO_BENEFICIO_CORTO, 90);
  assert.equal(AVISO_BENEFICIO_CORTO, 70);
});

test("lemaBeneficioCorto: texto en el tope nuevo (90) sin puntuación final pierde la palabra cortada", () => {
  const cortado = `${"Suave ".repeat(14)}piel a`;
  assert.equal(cortado.length, 90);
  assert.equal(lemaBeneficioCorto(cortado), `${"Suave ".repeat(14)}piel…`);
});

test("lemaBeneficioCorto: texto viejo cortado en 80 sigue detectándose con el tope en 90", () => {
  const viejo = "Delicado con tú piel dando luminosidad, suavidad con un delicado aroma a vainill";
  assert.equal(viejo.length, 80);
  assert.equal(lemaBeneficioCorto(viejo), "Delicado con tú piel dando luminosidad, suavidad con un delicado aroma a…");
});

test("lemaBeneficioCorto: texto de 80 que cierra con punto está completo", () => {
  const completo = `${"a ".repeat(39)}b.`;
  assert.equal(completo.length, 80);
  assert.equal(lemaBeneficioCorto(completo), completo);
});

test("lemaBeneficioCorto: entre 81 y 89 sin puntuación queda entero (no llegó a ningún tope)", () => {
  const medio = `${"Suave ".repeat(14)}hidra`;
  assert.equal(medio.length, 89);
  assert.equal(lemaBeneficioCorto(medio), medio);
  const ochentaYUno = `${"a ".repeat(40)}b`;
  assert.equal(ochentaYUno.length, 81);
  assert.equal(lemaBeneficioCorto(ochentaYUno), ochentaYUno);
});

test("lemaBeneficioCorto: corto, vacío o nulo", () => {
  assert.equal(lemaBeneficioCorto("  Exfoliante suave "), "Exfoliante suave");
  assert.equal(lemaBeneficioCorto(""), "");
  assert.equal(lemaBeneficioCorto(null), "");
  assert.equal(lemaBeneficioCorto(undefined), "");
});

test("lineaTarjeta: texto cortado en el tope nuevo (90) no termina a media palabra", () => {
  const cortado = `${"Suave ".repeat(14)}piel a`;
  assert.equal(lineaTarjeta({ beneficioCorto: cortado, beneficios: ["Piel grasa"] }), `${"Suave ".repeat(14)}piel…`);
});

test("contadorBeneficioCorto: cuenta caracteres sobre el tope, sin aviso hasta 70", () => {
  assert.deepEqual(contadorBeneficioCorto(""), { texto: "0/90", aviso: false });
  assert.deepEqual(contadorBeneficioCorto(null), { texto: "0/90", aviso: false });
  assert.deepEqual(contadorBeneficioCorto(undefined), { texto: "0/90", aviso: false });
  assert.deepEqual(contadorBeneficioCorto("x".repeat(70)), { texto: "70/90", aviso: false });
});

test("contadorBeneficioCorto: aviso desde 71 hasta el tope", () => {
  assert.deepEqual(contadorBeneficioCorto("x".repeat(71)), { texto: "71/90", aviso: true });
  assert.deepEqual(contadorBeneficioCorto("x".repeat(90)), { texto: "90/90", aviso: true });
});

test("contadorBeneficioCorto: cuenta lo que hay en el campo, espacios incluidos", () => {
  assert.deepEqual(contadorBeneficioCorto("  ab  "), { texto: "6/90", aviso: false });
});
