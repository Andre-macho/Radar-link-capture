const params = new URL(location.href).searchParams;
const campaign = params.get("campaign");
const api = "https://plglyfsoahqckketfmkp.supabase.co/functions/v1";
const status = document.querySelector("#status");
const panel = document.querySelector("#campaign");
const direct = document.querySelector("#continue");
const form = document.querySelector("#opt-in");
const email = document.querySelector("#email");
const authorize = document.querySelector("#authorized");
const submit = document.querySelector("#submit");
const contactStatus = document.querySelector("#contact-status");

function newAccessId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function requestDestination(endpoint) {
  const response = await fetch(endpoint, { method: "POST", credentials: "omit", keepalive: true });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("capture_unavailable");
  const result = await response.json();
  const url = new URL(result.destination);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("invalid_destination");
  }
  return { destination: url.href, recorded: [202, 200].includes(response.status) && result.status !== "redirect_only" };
}

async function capture(endpoint) {
  let timer;
  try {
    const result = await Promise.race([
      requestDestination(endpoint),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("capture_timeout")), 1200);
      }),
    ]);
    if (result === null) {
      panel.hidden = true;
      status.textContent = "Esta campanha está indisponível.";
      return false;
    }
    direct.href = result.destination;
    return result.recorded;
  } catch {
    // The direct link keeps the GET route and the same UUID while POST can finish.
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function saveContact(event, access, captured) {
  event.preventDefault();
  if (!authorize.checked || !form.reportValidity()) return;
  const plan = document.querySelector('input[name="interest"]:checked');
  if (!plan) {
    contactStatus.textContent = "Escolha um plano para participar da promoção.";
    document.querySelector('input[name="interest"]')?.focus();
    return;
  }
  const payload = {
    access,
    email: email.value.trim(),
    interest: plan.value,
    consent_version: "welcome-offers-v1",
    authorized: authorize.checked,
  };
  submit.disabled = true;
  contactStatus.textContent = "Registrando seu interesse…";
  try {
    await captured;
    const response = await fetch(`${api}/radar-link-opt-in`, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status !== 202) throw new Error("opt_in_unavailable");
    form.reset();
    email.disabled = true;
    authorize.disabled = true;
    contactStatus.textContent = "Obrigada! Seu contato foi registrado e aguarda verificação.";
    return;
  } catch {
    contactStatus.textContent = "Não foi possível confirmar o registro. Você pode tentar de novo ou ir direto ao perfil.";
    submit.disabled = false;
  }
}

function openCampaign() {
  if (!campaign || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(campaign)) {
    status.textContent = "Abra o link completo da campanha.";
    return;
  }
  const source = params.get("source");
  const placement = params.get("placement");
  const access = newAccessId();
  const query = new URLSearchParams({
    campaign,
    access,
    source: ["x", "web", "instagram", "facebook", "whatsapp"].includes(source) ? source : "other",
    placement: ["bio", "post", "photo", "video"].includes(placement) ? placement : "other",
  });
  const endpoint = `${api}/radar-link-capture?${query}`;
  direct.href = endpoint;
  panel.hidden = false;
  status.textContent = "";
  const captured = capture(endpoint);
  form.addEventListener("submit", (event) => void saveContact(event, access, captured));
}

if (document.prerendering) {
  document.addEventListener("prerenderingchange", openCampaign, { once: true });
} else {
  openCampaign();
}
