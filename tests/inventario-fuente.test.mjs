import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* El campo "Beneficio corto" de Inventario no tiene prueba de componente
   (no hay entorno de render). Se lee el JSX para que el tope, el contador
   accesible y su aviso no se pierdan en silencio. */

const fuente = readFileSync(new URL("../src/pages/Inventario.jsx", import.meta.url), "utf8");

/** El <input ... /> cuyo onChange guarda el beneficio corto. */
function inputBeneficio() {
  const fin = fuente.indexOf('onChange={campo("beneficioCorto")}');
  assert.ok(fin > 0, "no se encontró el input del beneficio corto");
  const inicio = fuente.lastIndexOf("<input", fin);
  const cierre = fuente.indexOf("/>", fin);
  return { inicio, cierre, texto: fuente.slice(inicio, cierre + 2) };
}

/** El elemento cuyo id es `id`, desde su etiqueta de apertura hasta el final del atributo className. */
function porId(id) {
  const pos = fuente.indexOf(`id="${id}"`);
  assert.ok(pos > 0, `no hay elemento con id="${id}"`);
  return { pos, apertura: fuente.slice(fuente.lastIndexOf("<", pos), fuente.indexOf(">", fuente.indexOf("className=", pos)) + 1) };
}

test("Inventario beneficio corto: el input usa el tope LARGO_BENEFICIO_CORTO", () => {
  assert.match(inputBeneficio().texto, /maxLength=\{LARGO_BENEFICIO_CORTO\}/);
});

test("Inventario beneficio corto: aria-describedby apunta al contador", () => {
  const m = /aria-describedby="([^"]+)"/.exec(inputBeneficio().texto);
  assert.ok(m, "el input no tiene aria-describedby");
  const ids = m[1].split(/\s+/);
  const contador = ids.find((id) => porId(id).apertura.includes("campo__contador"));
  assert.ok(contador, `ninguno de ${m[1]} es el contador`);
});

test("Inventario beneficio corto: el contador alterna campo__contador--aviso según contador.aviso", () => {
  const { apertura } = porId("beneficio-corto-contador");
  assert.match(apertura, /contador\.aviso\s*\?\s*" campo__contador--aviso"\s*:\s*""/);
});

test("Inventario beneficio corto: el contador queda fuera del <label> (Campo) para no entrar en el nombre del input", () => {
  const { inicio } = inputBeneficio();
  const abreCampo = fuente.lastIndexOf("<Campo", inicio);
  const cierraCampo = fuente.indexOf("</Campo>", inicio);
  assert.ok(abreCampo > 0 && cierraCampo > inicio, "el input no está dentro de un <Campo>");
  const { pos } = porId("beneficio-corto-contador");
  assert.ok(pos < abreCampo || pos > cierraCampo, "el contador está dentro del <Campo>, que es un <label>");
});
