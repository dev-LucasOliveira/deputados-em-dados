# Quadro Político

Plataforma aberta de transparência política (`quadropolitico.com.br`) que reúne o trabalho e a produção dos representantes públicos a partir de dados oficiais — hoje, deputados federais e senadores: proposições, leis aprovadas, votações nominais, presença, cota parlamentar, comparador lado a lado (mesmo cargo, no mesmo mandato ou em mandatos diferentes), teste de afinidade em 3 níveis com bússola política e desafios cívicos. O site mostra a legislatura em curso, calculada pela data, e permite consultar as anteriores guardadas em `web/data/{n}/`.

## Funcionalidades

- **Políticos:** deputados federais e senadores numa lista só, com busca por nome, filtros por cargo, UF e partido e ordenação por indicadores objetivos.
- **Página do estado:** os três senadores e os deputados federais de cada UF.
- **Perfil completo:** métricas comparadas com a mediana da própria Casa, proposições com link para o inteiro teor, histórico de votos nominais e detalhamento da cota parlamentar (categorias, fornecedores e série mensal).
- **Comparador lado a lado:** dois deputados federais frente a frente com referência da mediana da Câmara e lista de votações em que divergiram.
- **Teste de Afinidade & Bússola Política:** formulários Rápido (5 pautas), Médio (12 pautas) e Completo (25 pautas) cruzados com os votos reais de todos os deputados.
- **Desafios Cívicos:** *Duelo de Trabalho*, *Como o Plenário votou?* e *Escolha às Cegas*.

## Como atualizar os dados localmente

Requer apenas Python 3 (biblioteca padrão):

```bash
python3 collector/fetch.py   # baixa pacotes oficiais da Câmara em data/raw (~1 GB)
python3 collector/build.py   # processa métricas e gera os JSON estáticos em web/data/
python3 collector/materias.py # opcional: só refaz as ementas das votações (o build.py já chama)
cd web && python3 -m http.server 8765
```

## Deploy estático (Vercel)

O repositório já inclui `vercel.json` apontando `outputDirectory` para `web` (sem etapa de build necessária). O link compartilhado `/proposta/{id}` tem prévia própria, gerada por `api/proposta.mjs` (metatags) e `api/og.mjs` (imagem).

## Licença

O código é distribuído sob a [licença MIT](LICENSE).

- **Dados:** os arquivos em `web/data/` são gerados a partir dos [Dados Abertos da Câmara dos Deputados](https://dadosabertos.camara.leg.br/) e dos dados da [cota parlamentar](https://www.camara.leg.br/cotas). A licença MIT não se aplica aos dados de origem. Segundo o [FAQ dos Dados Abertos](https://dadosabertos.camara.leg.br/faq/faq-home.html), não há restrição a cobrar por aplicativos ou serviços que usem esses dados.
- **Nome e domínio:** a licença do código não autoriza o uso do nome "Quadro Político" ou do domínio `quadropolitico.com.br` para se apresentar como este projeto ou sugerir vínculo com ele.
