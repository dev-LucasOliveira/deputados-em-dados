# República Transparente

Plataforma aberta de transparência política que reúne o trabalho e a produção dos representantes públicos a partir de dados oficiais, de presidente a vereador. São mais de 300 mil pessoas, as votações da Câmara e do Senado desde 1991 e as eleições desde 1994. Deputados federais e senadores são acompanhados no cargo: proposições, leis aprovadas, votações nominais, presença, cota parlamentar, comparador lado a lado (mesmo cargo, no mesmo mandato ou em mandatos diferentes), dois testes (como você votaria e o que você pensa) e desafios cívicos. O site mostra a legislatura em curso, calculada pela data, e permite consultar as anteriores guardadas em `web/data/{n}/`.

## Funcionalidades

- **Políticos:** todos os cargos eletivos, de presidente a vereador, com busca por nome e filtros por cargo, período, estado, cidade e partido.
- **Página do estado:** o governador, os senadores, os deputados federais e os outros eleitos de cada UF.
- **Perfil completo:** para deputados federais e senadores, métricas comparadas com a mediana da própria Casa, proposições, votos nominais e cota parlamentar. Para os outros cargos, eleição, votos e bens declarados.
- **Pautas:** o que a Câmara está decidindo agora e o histórico pesquisável das propostas votadas na Câmara e no Senado desde 1991.
- **Comparador lado a lado:** duas pessoas do mesmo cargo, no mesmo período ou em períodos diferentes.
- **Como você votaria:** 12, 25 ou 44 votações reais, cruzadas com os votos de todos os deputados, para ver com quais deputados e partidos você votaria junto.
- **O que você pensa:** 24, 48 ou 96 afirmações em 8 temas, com a precisão de cada tamanho, rótulo, posição em economia e costumes e comparação com os votos reais.
- **Jogos:** duelos, perguntas e adivinhações com políticos de vários cargos e períodos.

## Como atualizar os dados localmente

Requer apenas Python 3 (biblioteca padrão):

```bash
python3 collector/fetch.py   # baixa pacotes oficiais da Câmara em data/raw (~1 GB)
python3 collector/build.py   # processa métricas e gera os JSON estáticos em web/data/
python3 collector/materias.py # opcional: só refaz as ementas das votações (o build.py já chama)
python3 collector/totais.py # conta as pessoas e votações da base inteira (web/data/totais.json)
cd web && python3 -m http.server 8765
```

## Deploy estático (Vercel)

O repositório já inclui `vercel.json` apontando `outputDirectory` para `web` (sem etapa de build necessária). O link compartilhado `/proposta/{id}` tem prévia própria, gerada por `api/proposta.mjs` (metatags) e `api/og.mjs` (imagem).

## Licença

O código é distribuído sob a [licença MIT](LICENSE).

- **Dados:** os arquivos em `web/data/` são gerados a partir dos [Dados Abertos da Câmara dos Deputados](https://dadosabertos.camara.leg.br/) e dos dados da [cota parlamentar](https://www.camara.leg.br/cotas). A licença MIT não se aplica aos dados de origem. Segundo o [FAQ dos Dados Abertos](https://dadosabertos.camara.leg.br/faq/faq-home.html), não há restrição a cobrar por aplicativos ou serviços que usem esses dados.
- **Nome:** a licença do código não autoriza o uso do nome "República Transparente" para se apresentar como este projeto ou sugerir vínculo com ele.
