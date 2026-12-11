const params = new URL(location.href).searchParams;
const campaign = params.getAll("campaign").length === 1 ? params.get("campaign").trim() : null;
const api = "https://plglyfsoahqckketfmkp.supabase.co/functions/v1";
const status = document.querySelector("#status");
const panel = document.querySelector("#campaign");
const direct = document.querySelector("#continue");
const form = document.querySelector("#opt-in");
const handle = document.querySelector("#x-handle");
const authorize = document.querySelector("#authorized");
const submit = document.querySelector("#submit");
const contactStatus = document.querySelector("#contact-status");
const languageGroup = document.querySelector("#languages");
const languageButtons = [...languageGroup.querySelectorAll("[data-language]")];
const handlePattern = /^@[a-z0-9_]{1,15}$/i;
let language = "pt";
let verification;

function show(element, key) {
  element.dataset.i18n = key;
  const text = translations[language][key];
  element.textContent = key === "verifyX" && verification
    ? text.replace("{recipient}", verification.recipient).replace("{code}", "RADAR " + verification.reference)
    : text;
}

function setLanguage(next) {
  language = next;
  document.documentElement.lang = language;
  languageGroup.setAttribute("aria-label", translations[language].language);
  handle.placeholder = translations[language].placeholder;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    show(element, element.dataset.i18n);
  }
  for (const button of languageButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
}

const browserLanguage = navigator.language?.toLowerCase().split(/[-_]/)[0];
setLanguage(["pt", "en", "es"].includes(browserLanguage) ? browserLanguage : "pt");
for (const button of languageButtons) {
  button.addEventListener("click", () => setLanguage(button.dataset.language));
}

function newAccessId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function requestDestination(endpoint) {
  const response = await fetch(endpoint, {
    method: "POST", body: "{}", credentials: "omit", keepalive: true,
    redirect: "error", signal: globalThis.AbortSignal?.timeout?.(15000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("capture_unavailable");
  const result = await response.json();
  const url = new URL(result.destination);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("invalid_destination");
  }
  return { destination: url.href, recorded: [202, 200].includes(response.status) && (result.status === "accepted" || result.status === "recorded") };
}

async function waitForCapture(pending, ms) {
  let timer;
  try {
    return await Promise.race([
      pending,
      new Promise(resolve => { timer = setTimeout(() => resolve(false), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function saveContact(event, access, ensureCapture) {
  event.preventDefault();
  if (submit.disabled) return;
  const suppliedHandle = handle.value.trim();
  if (!handlePattern.test(suppliedHandle)) {
    show(contactStatus, "invalidHandle");
    handle.focus();
    return;
  }
  if (!authorize.checked) {
    show(contactStatus, "consentRequired");
    authorize.focus();
    return;
  }
  const plan = document.querySelector('input[name="interest"]:checked');
  if (!plan) {
    show(contactStatus, "planRequired");
    document.querySelector('input[name="interest"]')?.focus();
    return;
  }
  const payload = {
    access,
    x_handle: suppliedHandle,
    language,
    interest: plan.value,
    consent_version: "x-welcome-offers-v1",
    authorized: authorize.checked,
  };
  submit.disabled = true;
  show(contactStatus, "saving");
  try {
    const destination = await ensureCapture();
    if (!destination) {
      show(contactStatus, "accessError");
      submit.disabled = false;
      return;
    }
    // Do not send a stale selection if consent changed during recovery.
    if (!authorize.checked || handle.value.trim() !== suppliedHandle ||
        plan.checked === false || language !== payload.language) {
      show(contactStatus, "reviewContact");
      submit.disabled = false;
      return;
    }
    const response = await fetch(`${api}/radar-link-opt-in`, {
      signal: globalThis.AbortSignal?.timeout?.(12000),
      method: "POST",
      redirect: "error",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status === 409) {
      const result = await response.json();
      show(contactStatus, result.status === "conflict" ? "contactConflict" : "accessExpired");
      submit.disabled = false;
      return;
    }
    if (response.status !== 202) throw new Error("opt_in_unavailable");
    let receipt;
    try { receipt = await response.json(); } catch { /* Older responses may omit details. */ }
    const proof = receipt?.verification;
    if (receipt?.status === "pending_verification" &&
        typeof proof?.recipient === "string" && handlePattern.test(proof.recipient) &&
        typeof proof.reference === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(proof.reference)) {
      verification = proof;
    }
    form.reset();
    handle.disabled = true;
    authorize.disabled = true;
    show(contactStatus, verification && translations[language].verifyX ? "verifyX" : "saved");
    if (translations[language].continuePrivacy) show(direct, "continuePrivacy");
    // Never navigate away from a verification reference, or trust a URL parameter.
    if (!proof && receipt?.status === "pending_verification" &&
        new URL(destination).origin === "https://privacy.com.br") {
      try { location.assign(destination); } catch { /* The direct link remains available. */ }
    }
    return;
  } catch {
    show(contactStatus, "saveError");
    submit.disabled = false;
  }
}

function openCampaign() {
  if (!campaign || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(campaign)) {
    show(status, "badCampaign");
    return;
  }
  const source = params.get("source")?.trim().toLowerCase();
  const placement = params.get("placement")?.trim().toLowerCase();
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
  show(status, "empty");
  let confirmed;
  async function capture() {
    try {
      const result = await requestDestination(endpoint);
      if (!result) {
        panel.hidden = true;
        show(status, "unavailable");
      } else if (!panel.hidden && !confirmed) {
        direct.href = result.destination;
        if (result.recorded) confirmed = result.destination;
      }
    } catch {
      // The GET route remains available. A network failure is not a receipt.
    }
    return !panel.hidden && confirmed;
  }

  let pending = capture();
  async function ensureCapture() {
    // A slow response received while filling out the form still counts.
    if (!confirmed) await waitForCapture(pending, 4000);
    if (panel.hidden) return false;
    if (!confirmed) {
      pending = capture();
      await waitForCapture(pending, 8000);
    }
    return !panel.hidden && confirmed;
  }
  form.addEventListener("submit", (event) => void saveContact(event, access, ensureCapture));
}

if (document.prerendering) {
  document.addEventListener("prerenderingchange", openCampaign, { once: true });
} else {
  openCampaign();
}
