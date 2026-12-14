import { useMemo, useState } from "react";
import { useDatos } from "../estado/contextos.js";
import { useCatalogo } from "../estado/useCatalogo.js";
import { pedidoDesdeCotizacion, PRESENTACIONES_EVENTO } from "../lib/dominio.js";
import { enlaceWhatsApp, fechaCorta, fechaLarga, money, num } from "../lib/formato.js";
import { Boton, Icono, Insignia, Modal, Tarjeta, Vacio } from "../ui/index.jsx";
import { useAviso } from "../ui/contextoAvisos.js";

/* Bandeja de solicitudes que llegan del recorrido de eventos de la tienda.
   Cada una se convierte en pedido (estado "Cotizado"), se responde por
   WhatsApp o se descarta. Nunca se borran: quedan como historial. */

const ESTADOS = { nueva: "Nueva", convertida: "Convertida en pedido", descartada: "Descartada" };
const TONO = { nueva: "caramelo", convertida: "salvia", descartada: "neutra" };

const FILTROS = [
  { id: "nueva", texto: "Nuevas" },
  { id: "convertida", texto: "Convertidas" },
  { id: "descartada", texto: "Descartadas" },
  { id: "todas", texto: "Todas" },
];

const estadoDe = (c) => c.estado || "nueva";

const mensajeRespuesta = (c) =>
  `Hola ${String(c.nombre || "").split(" ")[0]}, te escribimos de JabonesG 🌿 Recibimos tu cotización de ` +
  `${num(c.cantidad)} recordatorios${c.diseno ? ` (${c.diseno})` : ""} para tu ${String(c.evento || "evento").toLowerCase()}` +
  `${c.fecha ? ` del ${fechaLarga(c.fecha)}` : ""}. `;

export default function SolicitudesEventos({ alConvertir }) {
  const { cotizaciones = [], convertirCotizacion, actualizarCotizacion } = useDatos();
  const { todos: catalogo } = useCatalogo("aroma");
  const avisar = useAviso();
  const [filtro, setFiltro] = useState("nueva");
  const [ocupada, setOcupada] = useState(null);
  const [aDescartar, setADescartar] = useState(null);

  const visibles = useMemo(
    () => cotizaciones.filter((c) => filtro === "todas" || estadoDe(c) === filtro),
    [cotizaciones, filtro],
  );
  const nuevas = cotizaciones.filter((c) => estadoDe(c) === "nueva").length;

  const convertir = async (c) => {
    setOcupada(c.id);
    try {
      // Ids que mandó la tienda; las solicitudes viejas se enlazan por nombre.
      const pedido = await convertirCotizacion(pedidoDesdeCotizacion(c, catalogo), c.id);
      avisar(`Pedido de ${c.nombre} creado en «Cotizado»`, "exito");
      alConvertir?.(pedido);
    } catch (err) {
      avisar(`No se pudo convertir: ${err.message}`, "peligro");
    } finally {
      setOcupada(null);
    }
  };

  const descartar = async () => {
    const c = aDescartar;
    setADescartar(null);
    setOcupada(c.id);
    try {
      await actualizarCotizacion(c.id, { estado: "descartada" });
      avisar("Solicitud descartada", "exito");
    } catch (err) {
      avisar(`No se pudo descartar: ${err.message}`, "peligro");
    } finally {
      setOcupada(null);
    }
  };

  return (
    <>
      <div className="pestana-cabecera">
        <p>
          {nuevas} {nuevas === 1 ? "solicitud nueva" : "solicitudes nuevas"} desde la tienda
        </p>
      </div>

      <div className="chips chips--fila" style={{ marginBottom: 20 }}>
        {FILTROS.map((f) => (
          <button key={f.id} className={`chip ${filtro === f.id ? "activo" : ""}`} onClick={() => setFiltro(f.id)}>
            {f.texto}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <Tarjeta>
          <Vacio
            icono="regalo"
            titulo={cotizaciones.length === 0 ? "Aún no llegan solicitudes" : "Nada con ese filtro"}
            texto={
              cotizaciones.length === 0
                ? "Cuando una clienta arme su recordatorio en la tienda y lo envíe, aparece aquí."
                : "Prueba con otro filtro."
            }
          />
        </Tarjeta>
      ) : (
        <div className="pedidos">
          {visibles.map((c) => {
            const estado = estadoDe(c);
            const presentacion = PRESENTACIONES_EVENTO.find((p) => p.id === c.presentacion);
            const whatsapp = enlaceWhatsApp(c.telefono, mensajeRespuesta(c));
            const detalle = [
              ["Diseño", c.diseno === "Idea propia" && c.idea ? `Idea propia: ${c.idea}` : c.diseno],
              ["Color y aroma", [c.color, c.aroma].filter(Boolean).join(" · ")],
              ["Presentación", presentacion?.texto || c.presentacion],
              ["Etiqueta", c.etiqueta && `“${c.etiqueta}”`],
            ].filter(([, v]) => v);
            return (
              <Tarjeta key={c.id} className="pedido">
                <div className="pedido__cabecera">
                  <div>
                    <p className="pedido__cliente">{c.nombre}</p>
                    <p className="pedido__meta">
                      {[c.evento, c.fecha && `evento ${fechaCorta(c.fecha)}`, c.creado && `llegó ${fechaCorta(c.creado)}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Insignia tono={TONO[estado]}>{ESTADOS[estado] || estado}</Insignia>
                </div>

                <dl className="solicitud__detalle">
                  {detalle.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>

                <dl className="pedido__cifras">
                  <div>
                    <dt>Cantidad</dt>
                    <dd>{num(c.cantidad)}</dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>{c.total ? money(c.total) : "A cotizar"}</dd>
                  </div>
                  <div>
                    <dt>Anticipo</dt>
                    <dd className={c.anticipo ? "pedido__saldo" : ""}>{c.anticipo ? money(c.anticipo) : "—"}</dd>
                  </div>
                </dl>

                <div className="pedido__acciones">
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noreferrer noopener" className="pedido__whatsapp">
                      <Icono nombre="whatsapp" tam={15} /> Responder
                    </a>
                  )}
                  {estado === "nueva" && (
                    <>
                      <Boton
                        variante="fantasma"
                        tamano="pequeno"
                        icono="chequeo"
                        disabled={ocupada === c.id}
                        onClick={() => convertir(c)}
                      >
                        {ocupada === c.id ? "Creando..." : "Convertir en pedido"}
                      </Boton>
                      <Boton
                        variante="fantasma"
                        tamano="pequeno"
                        disabled={ocupada === c.id}
                        onClick={() => setADescartar(c)}
                        aria-label={`Descartar solicitud de ${c.nombre}`}
                      >
                        <Icono nombre="cerrar" tam={15} />
                      </Boton>
                    </>
                  )}
                </div>
              </Tarjeta>
            );
          })}
        </div>
      )}

      {aDescartar && (
        <Modal
          titulo="Descartar solicitud"
          alCerrar={() => setADescartar(null)}
          pie={
            <>
              <Boton variante="contorno" onClick={() => setADescartar(null)}>
                Cancelar
              </Boton>
              <Boton onClick={descartar} icono="cerrar">
                Descartar
              </Boton>
            </>
          }
        >
          <p>
            La solicitud de <strong>{aDescartar.nombre}</strong> pasa a «Descartadas». No se borra: puedes verla con el
            filtro «Descartadas».
          </p>
        </Modal>
      )}
    </>
  );
}
