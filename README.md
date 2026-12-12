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
