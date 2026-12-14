import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* La grilla y la tarjeta del catálogo son reglas de layout del requerimiento:
   botones dentro de la tarjeta, alturas iguales por fila y el ítem que sobra
   a la izquierda. Se leen del CSS para que un cambio no las rompa en silencio. */

const css = readFileSync(new URL("../src/pages/tienda.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Cuerpos de todas las reglas cuyo selector es exactamente `selector`,
    con el media query que las envuelve (o "" si no hay). */
function reglas(selector) {
  const encontradas = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const sel = m[1].trim();
    if (sel !== selector) continue;
    const antes = css.slice(0, m.index);
    const media = [...antes.matchAll(/@media([^{]+)\{/g)];
    // Dentro de un media si hay más llaves abiertas que cerradas desde él.
    let envoltura = "";
    for (let i = media.length - 1; i >= 0; i--) {
      const tramo = antes.slice(media[i].index + media[i][0].length);
      const abiertas = (tramo.match(/\{/g) || []).length;
      const cerradas = (tramo.match(/\}/g) || []).length;
      if (abiertas === cerradas) {
        envoltura = media[i][1].trim();
        break;
      }
    }
    encontradas.push({ media: envoltura, cuerpo: m[2] });
  }
  return encontradas;
}

const declaracion = (cuerpo, prop) => {
  const m = new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`).exec(cuerpo);
  return m ? m[1].trim() : null;
};

test("rejilla: grid de 2 columnas fuera de cualquier media query", () => {
  const base = reglas(".rejilla").filter((r) => r.media === "");
  assert.ok(base.length > 0, "no hay regla base de .rejilla");
  const cuerpo = base.map((r) => r.cuerpo).join(";");
  assert.equal(declaracion(cuerpo, "display"), "grid");
  assert.equal(declaracion(cuerpo, "grid-template-columns"), "repeat(2, 1fr)");
  assert.equal(declaracion(cuerpo, "gap"), "16px");
  assert.equal(declaracion(cuerpo, "justify-items"), "stretch");
});

test("rejilla: 4 columnas y gap 32px desde 861px", () => {
  const ancha = reglas(".rejilla").filter((r) => /min-width:\s*861px/.test(r.media));
  assert.ok(ancha.length > 0, "no hay .rejilla dentro de @media (min-width: 861px)");
  const cuerpo = ancha.map((r) => r.cuerpo).join(";");
  assert.equal(declaracion(cuerpo, "grid-template-columns"), "repeat(4, 1fr)");
  assert.equal(declaracion(cuerpo, "gap"), "32px");
});

test("rejilla: nada de auto-fill, auto-fit, centrado ni flex en ninguna regla", () => {
  for (const r of reglas(".rejilla")) {
    assert.doesNotMatch(r.cuerpo, /auto-fill|auto-fit/);
    assert.notEqual(declaracion(r.cuerpo, "justify-content"), "center");
    assert.notEqual(declaracion(r.cuerpo, "display"), "flex");
  }
});

test("rejilla: solo dos valores de gap, 16px en el celular y 32px desde 861px", () => {
  for (const r of reglas(".rejilla")) {
    const gap = declaracion(r.cuerpo, "gap");
    if (gap === null) continue;
    assert.equal(gap, /min-width:\s*861px/.test(r.media) ? "32px" : "16px", `gap ${gap} en "${r.media || "base"}"`);
  }
});

test("pieza: flex en columna con height 100%", () => {
  const cuerpo = reglas(".pieza").filter((r) => r.media === "").map((r) => r.cuerpo).join(";");
  assert.equal(declaracion(cuerpo, "display"), "flex");
  assert.equal(declaracion(cuerpo, "flex-direction"), "column");
  assert.equal(declaracion(cuerpo, "height"), "100%");
});

test("pieza: ninguna regla le pone flex-basis ni ancho fijo", () => {
  for (const r of reglas(".pieza")) {
    assert.equal(declaracion(r.cuerpo, "flex-basis"), null);
    assert.doesNotMatch(r.cuerpo, /(?:^|;|\s)flex\s*:/);
  }
});

test("pieza__pie: precio y botón anclados abajo con margin-top:auto", () => {
  const cuerpo = reglas(".pieza__pie").map((r) => r.cuerpo).join(";");
  assert.equal(declaracion(cuerpo, "margin-top"), "auto");
});
