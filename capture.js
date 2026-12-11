const input = new URL(location.href).searchParams;
const campaign = input.get("campaign");
const api = "https://plglyfsoahqckketfmkp.supabase.co/functions/v1";
const status = document.querySelector("#status");
const button = document.querySelector("#continue");

async function forward() {
  if (!campaign || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(campaign)) {
    status.textContent = "Abra o link completo da campanha.";
    return;
  }
  const fallback = `${api}/radar-inbound/click/${campaign}`;
  button.href = fallback;
  button.hidden = false;
  try {
    const source = input.get("source");
    const placement = input.get("placement");
    const query = new URLSearchParams({
      campaign,
      access: crypto.randomUUID(),
      source: ["x", "web", "instagram", "facebook", "whatsapp"].includes(source) ? source : "other",
      placement: ["bio", "post", "photo", "video"].includes(placement) ? placement : "other",
    });
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 1200);
    try {
      const response = await fetch(`${api}/radar-link-capture?${query}`, {
        method: "POST",
        credentials: "omit",
        signal: controller.signal,
      });
      if (response.status === 404) {
        status.textContent = "Esta campanha está indisponível.";
        button.hidden = true;
        return;
      }
      if (!response.ok) throw new Error("capture_unavailable");
      const { destination } = await response.json();
      const url = new URL(destination);
      if (url.protocol !== "https:" || url.username || url.password || url.port) throw new Error("invalid_destination");
      location.replace(url.href);
    } finally {
      clearTimeout(deadline);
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
