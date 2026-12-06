"use strict";

const config = window.historiasConfig;
const params = new URLSearchParams(location.search);
const preview = ["a", "b"].includes(params.get("vista")) ? params.get("vista") : null;
let visitor = null;
let assignedOnServer = false;
const visitorKey = "historias:visitor:v1";

if (!preview) {
  try {
    const saved = localStorage.getItem(visitorKey);
    visitor = /^[0-9a-f-]{36}$/.test(saved || "") ? saved : crypto.randomUUID();
    localStorage.setItem(visitorKey, visitor);
  } catch {
    visitor ||= globalThis.crypto?.randomUUID?.() || null;
  }
}

const bucket = visitor ? parseInt(visitor.slice(0, 2), 16) : Math.random() < 0.5 ? 0 : 1;
const experiment = config.checkoutMode === "checkout-ab" ? "checkout-v1" : "header-v1";
const fallbackVariant = experiment === "header-v1" && bucket % 2 ? "b" : "a";
let variant = experiment === "header-v1" ? preview || fallbackVariant : "a";
const provider = experiment === "checkout-v1" &&
  (preview ? preview === "b" : bucket % 4 >= 2) ? "whop" : "stripe";
const displayedPrice = "US$15";
document.querySelectorAll("[data-checkout-price]").forEach((price) => {
  price.textContent = displayedPrice;
});
const source = ["bio", "manychat"].includes(params.get("utm_medium")) ? params.get("utm_medium") : "otro";
const buttons = document.querySelectorAll("[data-checkout]");
const title = document.querySelector("#titular");
const rpcHeaders = { "Content-Type": "application/json", apikey: config.publicKey };

function showVariant(value) {
  const accent = document.createElement("em");
  accent.textContent = value === "b" ? "videos como los de Tata." : "una historia real.";
  title.replaceChildren(value === "b" ? "Aprende a hacer " : "Haz tu primer video con ", accent);
}

function record(event, provider = null) {
  if (preview || !visitor || !config.telemetryUrl || !config.publicKey) return;
  if (experiment === "header-v1" && !assignedOnServer) return;
  fetch(config.telemetryUrl, {
    method: "POST",
    headers: rpcHeaders,
    body: JSON.stringify({
      p_experiment: experiment,
      p_visitor: visitor,
      p_variant: variant,
      p_source: source,
      p_event: event,
      p_provider: provider
    }),
    keepalive: true
  }).catch(() => {});
}

async function assignHeader() {
  if (preview || !visitor || experiment !== "header-v1" || !config.assignmentUrl || !config.publicKey) return;
  try {
    const reply = await fetch(config.assignmentUrl, {
      method: "POST",
      headers: rpcHeaders,
      body: JSON.stringify({ p_visitor: visitor }),
      signal: AbortSignal.timeout(1200)
    });
    if (!reply.ok) return;
    const chosen = await reply.json();
    if (!["a", "b"].includes(chosen)) return;
    variant = chosen;
    assignedOnServer = true;
    try {
      localStorage.setItem("historias:assigned:v1:" + visitor, chosen);
    } catch {
      // The server still keeps the browser token's assignment.
    }
  } catch {
    // Keep the locally selected headline if production analytics are unavailable.
  }
}

if (!preview && visitor && experiment === "header-v1" && config.assignmentUrl) {
  try {
    const existing = localStorage.getItem("historias:assigned:v1:" + visitor);
    if (["a", "b"].includes(existing)) variant = existing;
  } catch {
    // The assignment endpoint can still answer for this visit.
  }
}
const canAssign = !preview && visitor && experiment === "header-v1" && config.assignmentUrl && config.publicKey;
if (canAssign) title.classList.add("assigning");
showVariant(variant);
const ready = assignHeader().then(() => {
  showVariant(variant);
  title.classList.remove("assigning");
  record("view");
});

async function openCheckout(event) {
  const status = document.getElementById(event.currentTarget.getAttribute("aria-describedby"));
  if (preview) {
    status.textContent = "Vista de revisión. El botón no abre un checkout.";
    status.hidden = false;
    return;
  }
  await ready;
  const url = provider === "whop" ? config.whopUrl : config.stripeUrl;
  if (config.checkoutMode === "pending" || !url) {
    record("intent");
    status.textContent = "Estamos preparando el pago del kit. Arriba ya puedes probar el primer ejercicio.";
    status.hidden = false;
    return;
  }
  record("checkout", provider);
  const target = new URL(url);
  if (provider === "stripe" && visitor) target.searchParams.set("client_reference_id", visitor);
  location.assign(target.href);
}

buttons.forEach((button) => button.addEventListener("click", openCheckout));
