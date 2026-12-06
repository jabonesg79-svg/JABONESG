import { TEXTO_PEDIDO_PEQUENO } from "../lib/dominio.js";

/** "Cómo funciona" de eventos, bajo el recorrido. Las condiciones de pago
    salen de Panel → Eventos → Condiciones; las vacías no se muestran. */
export default function ComoFuncionaEventos({ config }) {
  const umbral = Number(config?.umbralAnticipo) || 0;
  const porcentaje = Number(config?.porcentajeAnticipo) || 0;
  const minimo = Number(config?.pedidoMinimo) || 0;
  const anticipacion = Number(config?.diasAnticipacion) || 0;
  const pequeno = String(config?.textoPedidoPequeno || "").trim() || TEXTO_PEDIDO_PEQUENO;

  const pasos = [
    ["Arma tu recordatorio", "Elige diseño, color, aroma, presentación, cantidad y fecha."],
    ["Te confirmamos", "Revisamos tu cotización y te escribimos por WhatsApp con el precio final."],
    [
      "Pagas y producimos",
      umbral > 0 && porcentaje > 0
        ? `Desde ${umbral} unidades pedimos el ${porcentaje}% de anticipo para iniciar la producción y el saldo se paga al entregar. ${pequeno}`
        : pequeno,
    ],
  ];

  const notas = [
    minimo > 0 && `Pedido mínimo: ${minimo} unidades`,
    anticipacion > 0 && `Pide con ${anticipacion} días de anticipación`,
  ].filter(Boolean);

  return (
    <section className="como-eventos" aria-label="Cómo funciona">
      <h3 className="etiqueta">Cómo funciona</h3>
      <ol className="como-eventos__pasos">
        {pasos.map(([titulo, texto], i) => (
          <li key={titulo}>
            <span className="como-eventos__numero">{i + 1}</span>
            <div>
              <strong>{titulo}</strong>
              <p>{texto}</p>
            </div>
          </li>
        ))}
      </ol>
      {notas.length > 0 && <p className="como-eventos__notas">{notas.join(" · ")}</p>}
    </section>
  );
}
