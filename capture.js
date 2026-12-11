const input = new URL(location.href).searchParams;
const campaign = input.get("campaign");
const api = "https://plglyfsoahqckketfmkp.supabase.co/functions/v1";
const status = document.querySelector("#status");
const button = document.querySelector("#continue");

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
    method: "POST",
    credentials: "omit",
    keepalive: true,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("capture_unavailable");
  const { destination } = await response.json();
  const url = new URL(destination);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("invalid_destination");
  }
  return url.href;
}

async function forward() {
  if (!campaign || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(campaign)) {
    status.textContent = "Abra o link completo da campanha.";
    return;
  }
  let fallback = `${api}/radar-inbound/click/${campaign}`;
  button.href = fallback;
  button.hidden = false;
  try {
    const source = input.get("source");
    const placement = input.get("placement");
    const query = new URLSearchParams({
      campaign,
      access: newAccessId(),
      source: ["x", "web", "instagram", "facebook", "whatsapp"].includes(source) ? source : "other",
      placement: ["bio", "post", "photo", "video"].includes(placement) ? placement : "other",
    });
    const endpoint = `${api}/radar-link-capture?${query}`;
    fallback = endpoint;
    button.href = endpoint;
    let timer;
    try {
      const destination = await Promise.race([
        requestDestination(endpoint),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("capture_timeout")), 1200);
        }),
      ]);
      if (destination === null) {
        status.textContent = "Esta campanha está indisponível.";
        button.hidden = true;
        return;
      }
      location.replace(destination);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    location.replace(fallback);
  }
}

if (document.prerendering) {
  document.addEventListener("prerenderingchange", forward, { once: true });
} else {
  void forward();
}
