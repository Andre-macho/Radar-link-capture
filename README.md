# Radar-link-capture

Coloque o MP4 de 25 segundos em `assets/intro.mp4` e a capa em `assets/intro-poster.jpg`.
O objeto `media` no início de capture.js centraliza os caminhos relativos.
Sem capa, usa wallpaper.jpg. Sem mídia reproduzível, a prévia fica oculta.
Os quatro links no HTML seguem o perfil configurado no Privacy.

## Medição

A função radar-link-capture v2 só grava acessos. Para separar eventos, agrupe
por prefixo de access_id. Conte ca4000 como visita, ca4001 como clique na
assinatura simples, ca4003 em três meses, ca4006 em seis e ca4012 no anual.
O restante do UUID é aleatório e comum aos eventos de uma abertura da página.
Cliques repetidos no mesmo plano na mesma abertura são deduplicados.
A contagem bruta de registros inclui cliques. Filtre os prefixos antes de
calcular visitas. Cliques não comprovam pagamentos.

Execute `node --test tests/opt-in.test.cjs` para testar a vitrine sem rede.
