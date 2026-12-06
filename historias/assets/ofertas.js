"use strict";

const ofertas = { a: "creadores", b: "agencias" };
const pagina = document.body.dataset.oferta;
const params = new URLSearchParams(location.search);
const vista = Object.hasOwn(ofertas, params.get("vista")) ? params.get("vista") : null;

function obtenerVisitante() {
  const key = "historias:visitante:v2";
  const valido = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  try {
    const guardado = localStorage.getItem(key);
    if (valido.test(guardado || "")) return guardado;
    const nuevo = crypto.randomUUID();
    localStorage.setItem(key, nuevo);
    return nuevo;
  } catch {
    return globalThis.crypto?.randomUUID?.() || null;
  }
}

const visitante = vista ? null : obtenerVisitante();
if (!pagina) {
  const primero = visitante ? parseInt(visitante[0], 16) : Math.floor(Math.random() * 16);
  const destino = new URL(ofertas[vista || (primero < 8 ? "a" : "b")] + "/", location.href);
  destino.search = location.search;
  location.replace(destino);
} else {
  const formulario = document.querySelector("[data-reserva]");
  const estado = formulario.querySelector("[data-estado]");
  const submit = formulario.querySelector("button[type=submit]");
  const etiqueta = params.get("utm_medium");
  const fuente = ["manychat", "bio"].includes(etiqueta) ? etiqueta : "otro";
  const publicar = !vista && visitante && location.hostname === "soytata.xyz";

  async function registrar(correo, pagoMovil = false) {
    const config = window.ofertasHistorias;
    const respuesta = await fetch(config.reservasUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.publicKey },
      body: JSON.stringify({
        p_oferta: pagina, p_visitante: visitante, p_fuente: fuente,
        p_correo: correo, p_pago_movil: pagoMovil
      }),
      keepalive: !correo,
      signal: AbortSignal.timeout(8000)
    });
    if (!respuesta.ok || await respuesta.json() !== true) throw new Error("Reserva sin confirmar");
  }

  if (publicar) registrar(null).catch(() => {});

  formulario.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!publicar) {
      estado.textContent = "Vista de revisión. Tu correo no se envió.";
      return;
    }
    submit.disabled = true;
    estado.textContent = "Guardando tu reserva…";
    try {
      await registrar(formulario.elements.correo.value, formulario.elements.pagoMovil.checked);
      formulario.reset();
      estado.textContent = "Listo. Tu reserva quedó registrada. Te avisaremos por correo.";
    } catch {
      estado.textContent = "La reserva no se pudo confirmar. Intenta de nuevo en un momento.";
    } finally {
      submit.disabled = false;
    }
  });
}
