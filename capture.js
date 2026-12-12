// Configuração pública. Preencha telegram com https://t.me/canal ou https://t.me/+convite.
const config = {
  video: "./assets/intro.mp4",
  poster: "./assets/intro-poster.jpg",
  telegram: "",
  supabaseUrl: "https://plglyfsoahqckketfmkp.supabase.co",
  anonKey: "", // Somente chave pública publishable ou anon. Veja README.md.
};

const telegram = document.querySelector("#telegram");
if (/^https:\/\/t\.me\/(?:[a-zA-Z][a-zA-Z0-9_]{3,31}|\+[a-zA-Z0-9_-]+|joinchat\/[a-zA-Z0-9_-]+)\/?$/.test(config.telegram)) {
  telegram.href = config.telegram;
  telegram.hidden = false;
}

const video = document.querySelector("video");
const cover = new Image();
cover.onload = () => { video.poster = config.poster; };
video.poster = "./wallpaper.jpg";
cover.src = config.poster;
video.addEventListener("error", () => { document.querySelector("#preview").hidden = true; });
video.src = config.video;

const languages = document.querySelector("#languages");
const buttons = languages.querySelectorAll("[data-language]");
function setLanguage(lang) {
  const copy = translations[lang];
  document.documentElement.lang = lang;
  languages.setAttribute("aria-label", copy.language);
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = copy[node.dataset.i18n];
  }
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(button.dataset.language === lang));
  }
}
const preferred = navigator.language?.toLowerCase().split(/[-_]/)[0];
setLanguage(["en", "es"].includes(preferred) ? preferred : "pt");
for (const button of buttons) {
  button.addEventListener("click", () => setLanguage(button.dataset.language));
}

const params = new URL(location.href).searchParams;
const campaign = params.getAll("campaign").length === 1 ? params.get("campaign").trim() : null;
const api = "https://plglyfsoahqckketfmkp.supabase.co/functions/v1";

function newAccessId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Capture v2 accepts only UUIDs and campaign attribution. See README for reporting.
const eventCodes = {
  telegram: "20",
  promo_assinatura_simples: "01",
  promo_3_meses: "03",
  promo_6_meses: "06",
  promo_12_meses: "12",
};
function sessionId() {
  const name = "radar.storefront.session";
  const id = newAccessId();
  try {
    const saved = sessionStorage.getItem(name);
    if (/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(saved)) return saved;
    sessionStorage.setItem(name, id);
  } catch { /* Private browsing may limit storage to this page. */ }
  return id;
}

function referrerOrigin() {
  try {
    const url = new URL(document.referrer);
    if (["https:", "http:"].includes(url.protocol)) return url.origin.slice(0, 255);
  } catch { /* No incoming referrer. */ }
  return null;
}

let session;
function reportChoice(plan) {
  const key = config.anonKey?.trim();
  if (!key || !config.supabaseUrl?.trim() || !Object.hasOwn(eventCodes, plan)) return;
  try {
    const url = new URL(config.supabaseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
        url.search || url.hash || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)) return;
    const headers = { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" };
    if (!key.startsWith("sb_publishable_")) {
      const parts = key.split(".");
      if (parts.length !== 3 || JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))).role !== "anon") return;
      headers.Authorization = "Bearer " + key;
    }
    session ??= sessionId();
    const event = {
      plan, language: document.documentElement.lang.toUpperCase(),
      clicked_at: new Date().toISOString(), session_id: session, referrer: referrerOrigin(),
    };
    for (const field of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
      const value = params.get(field)?.trim();
      event[field] = value && !value.includes("@") ? value.slice(0, 128) : null;
    }
    fetch(url.origin + "/rest/v1/radar_storefront_clicks", {
      method: "POST", headers, body: JSON.stringify(event), keepalive: true,
      credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    }).catch(() => {});
  } catch { /* Invalid configuration or blocked network. Native links stay usable. */ }
}

function openCampaign() {
  const active = ["demo-privacy-41f06a6ac10c4824a5f4045ed22156ab", "demonstracao-web-radar-7d7244b8"];
  const slug = active.includes(campaign) ? campaign : active[0];
  const source = params.get("source")?.trim().toLowerCase();
  const placement = params.get("placement")?.trim().toLowerCase();
  const access = newAccessId();
  const context = {
    campaign: slug,
    source: ["x", "web", "instagram", "facebook", "whatsapp"].includes(source) ? source : "other",
    placement: ["bio", "post", "photo", "video"].includes(placement) ? placement : "other",
  };

  function record(code) {
    // One unique click per plan per page load, including on retries.
    const id = "ca40" + code + access.slice(6);
    const query = new URLSearchParams({ ...context, access: id });
    fetch(`${api}/radar-link-capture?${query}`, {
      method: "POST", body: "{}", credentials: "omit", referrerPolicy: "no-referrer",
      keepalive: true, redirect: "error",
    }).catch(() => {});
  }
  for (const link of document.querySelectorAll("[data-plan]")) {
    if (link.hidden) continue;
    link.addEventListener("click", () => {
      reportChoice(link.dataset.plan);
      record(eventCodes[link.dataset.plan]);
    });
  }
  record("00");
}

if (document.prerendering) {
  document.addEventListener("prerenderingchange", openCampaign, { once: true });
} else {
  openCampaign();
}
