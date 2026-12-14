import { useEffect, useState } from "react";
import { useDatos } from "../estado/contextos.js";
import { cambiarEnCatalogo, cargarCatalogos, crearEnCatalogo, importarEnCatalogo, useCatalogo } from "../estado/useCatalogo.js";
import {
  HEX_POR_DEFECTO,
  TIPOS_CATALOGO,
  documentosImportacion,
  hexValido,
  moverEnLista,
  planImportacion,
  problemaNombre,
  tipoCatalogo,
  usosDesdeDatos,
} from "../lib/catalogos.js";
import { ESTADOS_EVENTO_ACTIVOS } from "../lib/dominio.js";
import { SEMILLA_CATALOGOS } from "../lib/semillaCatalogos.js";
import { Boton, Campo, Icono, Insignia, Modal, Tarjeta, Vacio } from "../ui/index.jsx";
import { useAviso } from "../ui/contextoAvisos.js";
import "./panel.css";

/* Panel → Catálogos: las listas que alimentan formularios y filtros. Cada
   pestaña es el mismo <AdminCatalogo /> con otro tipo (ver TIPOS_CATALOGO). */

export default function Catalogos() {
  const [pestana, setPestana] = useState(TIPOS_CATALOGO[0].id);
  const [importando, setImportando] = useState(false);
  const actual = tipoCatalogo(pestana);

  return (
    <>
      <header className="cabecera-pagina">
        <div>
          <h1>Catálogos</h1>
          <p>Aromas, colores y demás opciones que ofrecen el inventario, los eventos y la tienda.</p>
        </div>
        <div className="cabecera-pagina__acciones">
          <Boton variante="contorno" icono="descarga" onClick={() => setImportando(true)}>
            Importar lista actual
          </Boton>
        </div>
      </header>

      <div className="pestanas" role="tablist" aria-label="Catálogos">
        {TIPOS_CATALOGO.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={pestana === t.id}
            className={`pestanas__boton ${pestana === t.id ? "activo" : ""}`}
            onClick={() => setPestana(t.id)}
          >
            {t.titulo}
          </button>
        ))}
      </div>

      <AdminCatalogo key={actual.id} tipo={actual.id} titulo={actual.titulo} />

      {importando && <Importar alCerrar={() => setImportando(false)} />}
    </>
  );
}

const FILTROS = [
  { id: "activos", texto: "Activos" },
  { id: "inactivos", texto: "Inactivos" },
  { id: "todos", texto: "Todos" },
];

/** Listar, crear, editar, activar o desactivar y ordenar los elementos de un tipo. */
export function AdminCatalogo({ tipo, titulo }) {
  const { items, todos, cargando, error, recargar } = useCatalogo(tipo);
  const avisar = useAviso();
  const conHex = Boolean(tipoCatalogo(tipo)?.conHex);
  const singular = tipoCatalogo(tipo)?.singular || tipo;
  const [filtro, setFiltro] = useState("activos");
  const [nuevo, setNuevo] = useState({ nombre: "", hex: HEX_POR_DEFECTO });
  const [errorNuevo, setErrorNuevo] = useState("");
  const [creando, setCreando] = useState(false);
  const [form, setForm] = useState(null);
  const [errorForm, setErrorForm] = useState("");
  const [guardando, setGuardando] = useState(false);

  const visibles = items.filter((i) =>
    filtro === "todos" ? true : filtro === "activos" ? i.activo !== false : i.activo === false,
  );
  const inactivos = items.filter((i) => i.activo === false).length;

  const crear = async (e) => {
    e.preventDefault();
    const problema = problemaNombre(todos, tipo, nuevo.nombre);
    if (problema) return setErrorNuevo(problema);
    setCreando(true);
    try {
      const { accion, item } = await crearEnCatalogo(tipo, nuevo.nombre, conHex ? { hex: nuevo.hex } : undefined);
      // La lista de esta pestaña puede estar vieja: el servidor tiene la última palabra.
      if (accion === "duplicado") return setErrorNuevo(`Ya existe «${item.nombre}».`);
      avisar(accion === "reactivar" ? `«${item.nombre}» ya existía inactivo: quedó activo` : `«${item.nombre}» agregado`, "exito");
      setNuevo({ nombre: "", hex: HEX_POR_DEFECTO });
      setErrorNuevo("");
    } catch (err) {
      setErrorNuevo(err.message);
    } finally {
      setCreando(false);
    }
  };

  const guardarEdicion = async () => {
    const problema = problemaNombre(todos, tipo, form.nombre, form.id);
    if (problema) return setErrorForm(problema);
    setGuardando(true);
    try {
      await cambiarEnCatalogo(form.id, {
        nombre: form.nombre,
        ...(conHex ? { extra: { ...(form.extra || {}), hex: hexValido(form.hex) ? form.hex : HEX_POR_DEFECTO } } : {}),
      });
      avisar("Cambios guardados. Lo ya guardado conserva el nombre anterior.", "exito");
      setForm(null);
    } catch (err) {
      setErrorForm(`No se pudo guardar: ${err.message}`);
    } finally {
      setGuardando(false);
    }
  };

  const alternarActivo = (i) =>
    cambiarEnCatalogo(i.id, { activo: i.activo === false })
      .then(() =>
        avisar(
          i.activo === false ? `«${i.nombre}» activo otra vez` : `«${i.nombre}» desactivado: ya no se ofrece, pero lo guardado lo conserva`,
          "exito",
        ),
      )
      .catch((err) => avisar(`No se pudo cambiar: ${err.message}`, "peligro"));

  const mover = async (indice, paso) => {
    const nuevaLista = moverEnLista(items, visibles, indice, paso);
    try {
      await Promise.all(
        nuevaLista.map((x, orden) => (Number(x.orden) === orden ? null : cambiarEnCatalogo(x.id, { orden }))).filter(Boolean),
      );
    } catch (err) {
      avisar(`No se pudo ordenar: ${err.message}`, "peligro");
    }
  };

  return (
    <>
      <div className="pestana-cabecera">
        <p>
          {items.length - inactivos} activos · {inactivos} inactivos. Desactivar no borra: lo que ya se
          guardó con este {singular} sigue mostrando su nombre.
        </p>
      </div>

      <form className="catalogo-nuevo" onSubmit={crear} noValidate>
        <Campo
          etiqueta={`Nuevo ${singular}`}
          placeholder="Escribe el nombre"
          maxLength={40}
          value={nuevo.nombre}
          aria-invalid={errorNuevo ? "true" : undefined}
          onChange={(e) => {
            setNuevo((n) => ({ ...n, nombre: e.target.value }));
            setErrorNuevo("");
          }}
        />
        {conHex && (
          <input
            type="color"
            className="color-fila__muestra"
            value={nuevo.hex}
            onChange={(e) => setNuevo((n) => ({ ...n, hex: e.target.value }))}
            aria-label="Color de la muestra"
          />
        )}
        <Boton type="submit" icono="mas" disabled={creando || cargando}>
          {creando ? "Agregando..." : "Agregar"}
        </Boton>
        {errorNuevo && (
          <p className="portada__error formulario__ancho" role="alert" style={{ flexBasis: "100%" }}>
            {errorNuevo}
          </p>
        )}
      </form>

      <div className="chips chips--fila" style={{ marginBottom: 16 }}>
        {FILTROS.map((f) => (
          <button key={f.id} className={`chip ${filtro === f.id ? "activo" : ""}`} onClick={() => setFiltro(f.id)}>
            {f.texto}
          </button>
        ))}
      </div>

      {error ? (
        <Tarjeta>
          <Vacio
            icono="alerta"
            titulo="No pudimos leer el catálogo"
            texto={error.message}
            accion={
              <Boton variante="suave" onClick={recargar}>
                Reintentar
              </Boton>
            }
          />
        </Tarjeta>
      ) : visibles.length === 0 ? (
        <Tarjeta>
          <Vacio
            icono="etiqueta"
            titulo={cargando ? "Cargando..." : items.length ? "Nada con ese filtro" : `Todavía no hay ${titulo.toLowerCase()}`}
            texto={
              items.length || cargando
                ? undefined
                : "Agrega el primero arriba, o usa «Importar lista actual» para traer los que ya se usan."
            }
          />
        </Tarjeta>
      ) : (
        <ul className="catalogo-eventos">
          {visibles.map((i, indice) => (
            <li key={i.id} className={`catalogo-item ${i.activo === false ? "catalogo-item--apagado" : ""}`}>
              <div className="catalogo-item__nombre">
                {conHex && <span className="muestra" style={{ background: i.extra?.hex || HEX_POR_DEFECTO }} aria-hidden="true" />}
                <span className="catalogo-eventos__nombre">{i.nombre}</span>
              </div>
              <button
                type="button"
                className={`conmutador ${i.activo === false ? "" : "activo"}`}
                role="switch"
                aria-checked={i.activo !== false}
                aria-label={`${i.nombre}: ${i.activo === false ? "inactivo" : "activo"}`}
                onClick={() => alternarActivo(i)}
              >
                <span className="conmutador__pista" aria-hidden="true" />
                {i.activo === false ? "Inactivo" : "Activo"}
              </button>
              <div className="catalogo-eventos__acciones">
                <span className="ordenar">
                  <button type="button" disabled={indice === 0} onClick={() => mover(indice, -1)} aria-label={`Subir ${i.nombre}`}>
                    <Icono nombre="flecha" tam={14} style={{ transform: "rotate(-90deg)" }} />
                  </button>
                  <button
                    type="button"
                    disabled={indice === visibles.length - 1}
                    onClick={() => mover(indice, 1)}
                    aria-label={`Bajar ${i.nombre}`}
                  >
                    <Icono nombre="flecha" tam={14} style={{ transform: "rotate(90deg)" }} />
                  </button>
                </span>
                <Boton
                  variante="fantasma"
                  tamano="pequeno"
                  icono="lapiz"
                  onClick={() => {
                    setErrorForm("");
                    setForm({ ...i, hex: i.extra?.hex || HEX_POR_DEFECTO });
                  }}
                >
                  Editar
                </Boton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <Modal
          titulo={`Editar ${singular}`}
          alCerrar={() => setForm(null)}
          pie={
            <>
              <Boton variante="contorno" onClick={() => setForm(null)}>
                Cancelar
              </Boton>
              <Boton onClick={guardarEdicion} disabled={guardando} icono="chequeo">
                {guardando ? "Guardando..." : "Guardar"}
              </Boton>
            </>
          }
        >
          <form
            className="portada__campos"
            onSubmit={(e) => {
              e.preventDefault();
              guardarEdicion();
            }}
          >
            <Campo
              etiqueta="Nombre"
              maxLength={40}
              value={form.nombre}
              aria-invalid={errorForm ? "true" : undefined}
              onChange={(e) => {
                setForm((f) => ({ ...f, nombre: e.target.value }));
                setErrorForm("");
              }}
              pista="Renombrar no cambia jabones, pedidos ni diseños ya guardados."
            />
            {conHex && (
              <div className="color-fila">
                <input
                  type="color"
                  className="color-fila__muestra"
                  value={form.hex}
                  onChange={(e) => setForm((f) => ({ ...f, hex: e.target.value }))}
                  aria-label="Color de la muestra"
                />
                <span className="campo__pista">Muestra que ven la clienta y el panel.</span>
              </div>
            )}
            {errorForm && (
              <p className="portada__error" role="alert">
                {errorForm}
              </p>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}

const ESTADO_IMPORTAR = {
  nuevo: { tono: "salvia", texto: "Se crea activo" },
  inactivo: { tono: "beige", texto: "Solo en datos viejos: se crea inactivo" },
  existe: { tono: "neutra", texto: "Ya existe" },
};

/** Revisión antes de importar: grupos por slug, variantes con sus usos,
    posibles errores de tipeo y qué nombre gana en cada grupo. */
function Importar({ alCerrar }) {
  const { productos, disenos, pedidosEventos, cotizaciones = [] } = useDatos();
  const { todos, cargando, error } = useCatalogo(TIPOS_CATALOGO[0].id);
  const avisar = useAviso();
  const [elecciones, setElecciones] = useState({});
  const [guardando, setGuardando] = useState(false);

  // El plan se arma con la lista recién leída del servidor, no con la de la
  // pestaña: otro equipo pudo haber creado elementos mientras tanto.
  useEffect(() => {
    cargarCatalogos(true);
  }, []);

  const plan = planImportacion({
    semilla: SEMILLA_CATALOGOS,
    usos: usosDesdeDatos({
      productos,
      disenos,
      pedidosEventos,
      cotizaciones,
      estadosPedidoActivos: ESTADOS_EVENTO_ACTIVOS,
    }),
    existentes: todos,
  });
  const docs = documentosImportacion(plan, elecciones, todos);
  const cuenta = (estado) => plan.filter((g) => g.estado === estado).length;

  const confirmar = async () => {
    setGuardando(true);
    try {
      const creados = await importarEnCatalogo(docs);
      avisar(`${creados.length} elementos importados`, "exito");
      alCerrar();
    } catch (err) {
      avisar(`No se pudo importar: ${err.message}`, "peligro");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      ancho
      titulo="Importar lista actual"
      alCerrar={alCerrar}
      pie={
        <>
          <Boton variante="contorno" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={confirmar} disabled={guardando || cargando || Boolean(error) || docs.length === 0} icono="chequeo">
            {guardando
              ? "Importando..."
              : cargando
                ? "Revisando el catálogo..."
                : docs.length
                  ? `Importar ${docs.length}`
                  : "Nada que importar"}
          </Boton>
        </>
      }
    >
      <p style={{ marginBottom: 12, color: "var(--taupe)", fontSize: 13.5 }}>
        Junta la lista que estaba en el código con lo que ya usan jabones, diseños, pedidos y solicitudes.
        Las variantes de un mismo nombre («Lavanda», «lavanda ») van juntas: elige cuál queda. Nada se
        guarda hasta confirmar, y lo que ya existe se salta.
      </p>
      {error && (
        <p className="portada__error" role="alert" style={{ marginBottom: 12 }}>
          No se pudo leer el catálogo actual: sin eso no se sabe qué ya existe. {error.message}
        </p>
      )}
      <div className="importar-resumen">
        <Insignia tono="salvia">{cuenta("nuevo")} nuevos</Insignia>
        <Insignia tono="beige">{cuenta("inactivo")} inactivos</Insignia>
        <Insignia tono="neutra">{cuenta("existe")} ya existen</Insignia>
      </div>

      {TIPOS_CATALOGO.map((t) => {
        const grupos = plan.filter((g) => g.tipo === t.id);
        if (!grupos.length) return null;
        return (
          <section key={t.id}>
            <h3 className="formulario__bloque">{t.titulo}</h3>
            {grupos.map((g) => {
              const elegido = elecciones[g.clave] || g.sugerido;
              const estado = ESTADO_IMPORTAR[g.estado];
              return (
                <div key={g.clave} className="importar-grupo">
                  <div className="importar-grupo__cabeza">
                    {t.conHex && <span className="muestra" style={{ background: g.hex || HEX_POR_DEFECTO }} aria-hidden="true" />}
                    <strong>{g.estado === "existe" ? g.existente.nombre : elegido}</strong>
                    <Insignia tono={estado.tono}>{estado.texto}</Insignia>
                    {g.variantes.length > 1 && <Insignia tono="caramelo">{g.variantes.length} variantes</Insignia>}
                    {g.parecidos.length > 0 && (
                      <Insignia tono="peligro" icono="alerta">
                        ¿Error de tipeo? Parecido a {g.parecidos.join(", ")}
                      </Insignia>
                    )}
                    <span className="producto-celda__meta">
                      {g.usos} {g.usos === 1 ? "registro" : "registros"} ({g.usosActivos} vigentes)
                      {g.enSemilla ? " · en la lista del código" : ""}
                    </span>
                  </div>
                  {g.estado !== "existe" && g.variantes.length > 1 && (
                    <div className="importar-grupo__variantes" role="radiogroup" aria-label={`Nombre para ${elegido}`}>
                      {g.variantes.map((v) => (
                        <label key={v.nombre}>
                          <input
                            type="radio"
                            name={g.clave}
                            checked={elegido === v.nombre}
                            onChange={() => setElecciones((e) => ({ ...e, [g.clave]: v.nombre }))}
                          />
                          «{v.nombre}» · {v.usos} {v.usos === 1 ? "uso" : "usos"}
                          {v.enSemilla ? " · lista del código" : ""}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </Modal>
  );
}
