# Radar-link-capture

Coloque o MP4 de 25 segundos em `assets/intro.mp4` e a capa em `assets/intro-poster.jpg`.
O objeto `config` no início de capture.js centraliza os caminhos relativos.
Preencha `config.telegram` com o endereço HTTPS público do canal ou convite t.me.
Com o campo vazio ou inválido, a barra não aparece. Use somente links destinados à divulgação pública.
A marca Privacy é carregada do SVG em privacy.com.br. O Telegram usa SVG local.
Sem capa, usa wallpaper.jpg. Sem mídia reproduzível, a prévia fica oculta.
Os quatro links no HTML seguem o perfil configurado no Privacy.

## Medição

A função radar-link-capture v2 só grava acessos. Para separar eventos, agrupe
por prefixo de access_id. Conte ca4000 como visita, ca4001 como clique na
assinatura simples, ca4003 em três meses, ca4006 em seis e ca4012 no anual e ca4020 no Telegram.
O restante do UUID é aleatório e comum aos eventos de uma abertura da página.
Cliques repetidos no mesmo plano na mesma abertura são deduplicados.
A contagem bruta de registros inclui cliques. Filtre os prefixos antes de
calcular visitas. Cliques não comprovam pagamentos.

Execute `node --test tests/opt-in.test.cjs` para testar a vitrine sem rede.

## Relatório de escolhas via REST

1. No SQL Editor do projeto, execute [sql/setup.sql](sql/setup.sql) uma vez. A Data API precisa expor o schema public. A tabela permite ao papel anon inserir apenas as colunas de evento. O servidor define id e received_at.
2. No início de capture.js, confira config.supabaseUrl e preencha config.anonKey com a chave publishable ou a anon legada do mesmo projeto. Nunca publique chaves secret ou service_role. Se trocar de projeto, acrescente a nova origem a connect-src no index.html, preservando a origem da função existente.
3. Publique a configuração. Com URL ou chave vazia, só a telemetria anterior funciona. Para desativar o REST, esvazie anonKey.
4. Abra a página com `?utm_source=x&utm_medium=bio&utm_campaign=teste`, escolha um plano e confira o POST para /rest/v1/radar_storefront_clicks na aba Rede com o registro preservado (HTTP 201). Execute [sql/report.sql](sql/report.sql) no SQL Editor para consultar os últimos 30 dias.

A tabela conta cada clique, inclusive repetições e Telegram quando habilitado. Não some esses dados aos da função anterior.
O ID aleatório dura a sessão da aba ou a abertura da página se o armazenamento estiver bloqueado.
O referrer contém apenas a origem quando disponível. Use UTMs sem dados pessoais.
O envio é de melhor esforço. Bloqueios de rede podem causar perdas e terceiros podem enviar eventos com a chave pública.
Cliques não comprovam pagamento. Rode `node --test tests/*.test.cjs` para validar o cliente localmente.
