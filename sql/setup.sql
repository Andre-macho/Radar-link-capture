-- Executar uma vez no SQL Editor do projeto da vitrine.
begin;
create table public.radar_storefront_clicks (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  clicked_at timestamptz not null check (isfinite(clicked_at)),
  session_id uuid not null,
  plan text not null check (plan in (
    'promo_assinatura_simples', 'promo_3_meses', 'promo_6_meses', 'promo_12_meses', 'telegram'
  )),
  language text not null check (language in ('PT', 'EN', 'ES')),
  referrer varchar(255) check (referrer ~ '^https?://[^/?#@[:space:]]+$'),
  utm_source varchar(128),
  utm_medium varchar(128),
  utm_campaign varchar(128),
  utm_content varchar(128),
  utm_term varchar(128)
);
create index radar_storefront_clicks_received_idx on public.radar_storefront_clicks (received_at);
alter table public.radar_storefront_clicks enable row level security;
revoke all on public.radar_storefront_clicks from public, anon, authenticated;
grant insert (clicked_at, session_id, plan, language, referrer,
              utm_source, utm_medium, utm_campaign, utm_content, utm_term)
  on public.radar_storefront_clicks to anon;
create policy "Anonymous storefront clicks" on public.radar_storefront_clicks
  for insert to anon with check (session_id is not null and plan is not null);
commit;
