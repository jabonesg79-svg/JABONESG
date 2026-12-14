import { useId, useMemo, useState } from "react";
import { crearEnCatalogo, useCatalogo } from "../estado/useCatalogo.js";
import { buscarPorSlug, seleccionGuardada, slugCatalogo, tipoCatalogo, vincularPorSlug } from "../lib/catalogos.js";
import { useAviso } from "../ui/contextoAvisos.js";

/* Selectores del catálogo (aromas, colores, presentaciones...). Ofrecen solo
   lo activo, en el orden del panel. Un registro que apunta a un elemento ya
   desactivado sigue mostrando su nombre, pero ese elemento no se ofrece. */

/**
 * Combobox de un elemento. `value` es el id; `nombre`, el nombre guardado en
 * el registro (manda sobre el del catálogo: renombrar no cambia la historia).
 * `onChange(id, nombre)`. Con `crear` (solo el panel), escribir algo que no
 * existe ofrece «Crear "X"» al final; si existe pero está inactivo, lo
 * reactiva en vez de duplicarlo.
 */
export function SelectCatalogo({
  tipo,
  value,
  nombre,
  onChange,
  crear = false,
  etiqueta,
  placeholder = "Escribe para buscar",
  vacio,
  pista,
}) {
  const { todos, activos, cargando } = useCatalogo(tipo);
  const avisar = useAviso();
  const base = useId();
  const [texto, setTexto] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState("");

  // Registro viejo sin id: se muestra enlazado por slug con lo que haya.
  const actual = vincularPorSlug(todos, tipo, value, nombre);
  const visible = texto ?? actual.nombre;
  const buscado = texto === null ? "" : slugCatalogo(texto);

  const opciones = useMemo(() => {
    const lista = activos
      .filter((i) => !buscado || slugCatalogo(i.nombre).includes(buscado))
      .map((i) => ({ clave: i.id, accion: "elegir", item: i, texto: i.nombre }));
    if (vacio && !buscado) lista.unshift({ clave: "__vacio", accion: "vaciar", texto: vacio });
    if (crear && buscado && !activos.some((i) => slugCatalogo(i.nombre) === buscado)) {
      const inactivo = buscarPorSlug(todos, tipo, texto);
      lista.push(
        inactivo
          ? { clave: "__activar", accion: "crear", texto: `Activar «${inactivo.nombre}»` }
          : { clave: "__crear", accion: "crear", texto: `Crear «${texto.trim()}»` },
      );
    }
    return lista;
  }, [activos, buscado, crear, texto, todos, tipo, vacio]);

  const cerrar = () => {
    setAbierto(false);
    setTexto(null);
    setResaltado(0);
  };

  const elegir = async (opcion) => {
    setError("");
    if (opcion.accion === "vaciar") {
      onChange("", "");
      return cerrar();
    }
    if (opcion.accion === "elegir") {
      onChange(opcion.item.id, opcion.item.nombre);
      return cerrar();
    }
    setCreando(true);
    try {
      // Si ya existía (otro equipo lo creó o estaba inactivo), se elige ese.
      const { accion, item } = await crearEnCatalogo(tipo, texto);
      onChange(item.id, item.nombre);
      avisar(
        accion === "crear"
          ? `«${item.nombre}» quedó en el catálogo`
          : accion === "reactivar"
            ? `«${item.nombre}» estaba inactivo: quedó activo`
            : `«${item.nombre}» ya estaba en el catálogo`,
        "exito",
      );
      cerrar();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreando(false);
    }
  };

  const alTeclear = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!abierto) return setAbierto(true);
      const paso = e.key === "ArrowDown" ? 1 : -1;
      setResaltado((r) => (opciones.length ? (r + paso + opciones.length) % opciones.length : 0));
    } else if (e.key === "Enter") {
      // Dentro de un formulario, Enter elige; no envía.
      if (abierto && opciones[resaltado]) {
        e.preventDefault();
        elegir(opciones[resaltado]);
      }
    } else if (e.key === "Escape") {
      if (abierto) {
        // El Escape cierra la lista, no el modal que la contiene (el modal
        // escucha en window; esto corta la propagación nativa también).
        e.stopPropagation();
        cerrar();
      }
    }
  };

  const idLista = `${base}-lista`;
  const idOpcion = (i) => `${base}-op-${i}`;
  const singular = tipoCatalogo(tipo)?.singular || tipo;

  return (
    <div className="campo combo">
      {etiqueta && (
        <label className="campo__etiqueta" htmlFor={`${base}-entrada`}>
          {etiqueta}
        </label>
      )}
      <input
        id={`${base}-entrada`}
        className="campo__control"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && opciones[resaltado] ? idOpcion(resaltado) : undefined}
        aria-invalid={error ? "true" : undefined}
        autoComplete="off"
        placeholder={cargando ? "Cargando..." : vacio && !visible ? vacio : placeholder}
        value={visible}
        disabled={creando}
        maxLength={40}
        onFocus={() => setAbierto(true)}
        onClick={() => setAbierto(true)}
        onBlur={cerrar}
        onChange={(e) => {
          setTexto(e.target.value);
          setAbierto(true);
          setResaltado(0);
          setError("");
        }}
        onKeyDown={alTeclear}
      />
      {abierto && (
        <ul className="combo__lista" id={idLista} role="listbox" aria-label={etiqueta || singular}>
          {opciones.length === 0 ? (
            <li className="combo__nada">
              {cargando ? "Cargando..." : activos.length ? "Nada con ese nombre" : `Todavía no hay ${singular} en el catálogo`}
            </li>
          ) : (
            opciones.map((o, i) => (
              <li
                key={o.clave}
                id={idOpcion(i)}
                role="option"
                aria-selected={o.accion === "elegir" ? o.item.id === actual.id : !actual.id && o.accion === "vaciar"}
                className={[
                  "combo__opcion",
                  i === resaltado ? "activa" : "",
                  o.accion === "crear" ? "combo__opcion--crear" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                // mousedown: elige antes de que el blur cierre la lista.
                onMouseDown={(e) => {
                  e.preventDefault();
                  elegir(o);
                }}
                onMouseEnter={() => setResaltado(i)}
              >
                {o.item?.extra?.hex && <span className="muestra" style={{ background: o.item.extra.hex }} aria-hidden="true" />}
                {o.texto}
              </li>
            ))
          )}
        </ul>
      )}
      {error ? <span className="portada__error" role="alert">{error}</span> : pista && <span className="campo__pista">{pista}</span>}
    </div>
  );
}

/**
 * Selección múltiple en chips (beneficios, colores de un pedido). Con
 * `crear`, abajo un buscador que también crea. `ids` y `nombres` van en paralelo;
 * `onChange(ids, nombres)`. Lo elegido que ya no está activo (o que viene de
 * un registro viejo sin enlace) se muestra marcado y se puede quitar.
 */
export function ChipsCatalogo({ tipo, ids, nombres, onChange, etiqueta, crear = false }) {
  const { todos, activos, cargando } = useCatalogo(tipo);
  const elegidos = seleccionGuardada(todos, tipo, ids, nombres);
  const clave = (x) => x.id || `slug:${slugCatalogo(x.nombre)}`;
  const esta = (item) => elegidos.some((x) => x.id === item.id);
  const fuera = elegidos.filter((x) => !x.id || !activos.some((i) => i.id === x.id));

  const emitir = (lista) =>
    onChange(
      lista.map((x) => x.id),
      lista.map((x) => x.nombre),
    );
  const alternar = (item) =>
    emitir(esta(item) ? elegidos.filter((x) => x.id !== item.id) : [...elegidos, { id: item.id, nombre: item.nombre }]);
  const quitar = (x) => emitir(elegidos.filter((y) => clave(y) !== clave(x)));

  return (
    <div className="formulario__ancho campo">
      <span className="campo__etiqueta">{etiqueta}</span>
      <div className="chips" style={{ margin: 0 }} role="group" aria-label={etiqueta}>
        {activos.map((i) => (
          <button
            key={i.id}
            type="button"
            className={`chip ${esta(i) ? "activo" : ""}`}
            aria-pressed={esta(i)}
            onClick={() => alternar(i)}
          >
            {i.nombre}
          </button>
        ))}
        {fuera.map((x) => (
          <button
            key={clave(x)}
            type="button"
            className="chip activo"
            aria-pressed="true"
            title="Ya no está en el catálogo activo: tócalo para quitarlo"
            onClick={() => quitar(x)}
          >
            {x.nombre} ×
          </button>
        ))}
      </div>
      {crear && (
        // Buscar o crear uno que no está entre los chips; queda marcado.
        <SelectCatalogo
          tipo={tipo}
          crear
          value=""
          nombre=""
          placeholder="¿Otro? Escríbelo para buscarlo o crearlo"
          onChange={(id, nombre) => {
            if (id && !elegidos.some((x) => x.id === id)) emitir([...elegidos, { id, nombre }]);
          }}
        />
      )}
      {!cargando && activos.length === 0 && (
        <span className="campo__pista">Todavía no hay opciones: agrégalas en Panel → Catálogos.</span>
      )}
    </div>
  );
}
