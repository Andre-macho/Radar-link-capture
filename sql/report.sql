-- SQL Editor. Últimos 30 dias pelo relógio do servidor.
select plan as escolha, language as idioma, utm_campaign as campanha,
       count(*) as cliques, count(distinct session_id) as sessoes
from public.radar_storefront_clicks
where received_at >= now() - interval '30 days'
group by plan, language, utm_campaign
order by cliques desc, escolha, idioma;
