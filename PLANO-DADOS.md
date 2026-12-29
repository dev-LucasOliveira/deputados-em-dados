# Quais dados faltam e quais trazer primeiro

Medido em `web/data/` (dados de 28/12/2026) e fontes testadas em 28 e 29/12/2026. Nada foi implementado.

## Resumo

- **Bem cobertos:** deputados federais e senadores do mandato atual, eleições de todos os cargos e contas dos estados.
- **Maiores vazios:** o mandato dos deputados estaduais (só Minas) e dos vereadores (só a cidade de São Paulo), o programa de governo de quem governa, a equipe dos senadores e o dinheiro dos mandatos anteriores.
- **As 5 primeiras, na ordem:**
  1. Equipe, moradia e gastos fora da cota dos senadores.
  2. Programa de governo do presidente e dos governadores.
  3. Projetos e leis dos deputados estaduais em mais 8 estados.
  4. Investimento e arrecadação própria de estados e capitais.
  5. Emendas, moradia e equipe dos deputados nos dois mandatos anteriores.
- Todas usam fonte oficial, sem chave de acesso e sem arquivo grande novo.

## 1. O que existe hoje

"Cheio" é acima de 90% das pessoas ou lugares; "parcial" é o resto que tem algo.

### Deputados federais

| Dado | 1991 a 2002 (49 a 51) | 2003 a 2018 (52 a 55) | 2019 a 2022 (56) | 2023 a 2026 (57) |
|---|---|---|---|---|
| Votos no plenário | cheio, sem datas | cheio | cheio | cheio |
| Presença | vazio | cheio (52: 97%) | cheio | cheio |
| Voto com o governo | 0%, 37% e 91% | cheio (52: 94%) | cheio | 99% |
| Voto com o partido | 0%, 35% e 92% | 94%, 67%, 83% e 81% | 96% | 45% |
| Cota | vazio | vazio na 52; cheio depois | cheio | cheio |
| Cota comparada ao teto | vazio | vazio | vazio | 99% |
| Custo da equipe | vazio | vazio | vazio | verba: 588 de 649; número de pessoas: 566 |
| Emendas (para onde foi o dinheiro) | vazio | vazio | vazio | 548 de 649 |
| Relatorias | vazio | vazio | vazio | 538 de 649 |
| Eleição, bens e campanha | vazio | vazio | vazio | 558 a 584 de 649 |

### Senadores

| Dado | 1991 a 2002 | 2003 a 2010 | 2011 a 2018 | 2019 a 2026 |
|---|---|---|---|---|
| Votos, projetos e leis | cheio | cheio | cheio | cheio |
| Participação nas votações | 49 vazio; depois 87 a 92% | 87 a 92% | 87 a 92% | 87 a 92% |
| Voto com o governo | vazio | vazio | vazio | cerca de 80% |
| Relatorias | desde 1999 | sim | sim | sim |
| Cota | vazio | vazio | cerca de 92% | 93 a 94% |
| Emendas | vazio | vazio | vazio | só 2024 a 2026 (82 pessoas) |
| Eleição e bens | 496 pessoas, eleições de 1994 a 2026 | idem | idem | idem |
| **Equipe, moradia, viagens e correios** | vazio | vazio | vazio | **vazio** |

### Quem governa

| Dado | Presidente | Governadores | Prefeitos |
|---|---|---|---|
| Eleição | 1994 a 2026, cheio | 1994 a 2026, 27 de 27 | 1996 a 2024, cerca de 5,5 mil por eleição |
| Bens | desde 2006 | desde 2006 | desde 2008, cerca de 95% |
| Campanha | 2018, 2022 e 2026 | 2018, 2022 e 2026 | 2020 e 2024 |
| Contas | gasto por área até 2025 | 2015 a 2025, 27 de 27 | 2025: 5.521 de 5.569 cidades; 2021 a 2024: cerca de 553; 2017 a 2020: 157 |
| Resultados | inflação, PIB, emprego e dívida | população, bebês, homicídios, Ideb, água, desemprego | população, bebês, homicídios, Ideb, empregos (2021 a 2025) |
| Relação com o Legislativo | medidas provisórias e vetos (2002 em diante), projetos | vazio | vazio |
| **Programa de governo** | vazio | vazio | vazio |
| **Investimento e arrecadação própria** | vazio | vazio | vazio |
| Viagens, cartão, ministros | vazio | vazio | vazio |

As contas das cidades se completam sozinhas toda noite. Faltavam 41.714 consultas; a última rodada fez 6.858. Nesse ritmo, faltam 6 a 7 noites.

### Estaduais e vereadores

| Dado | Deputados estaduais | Vereadores |
|---|---|---|
| Eleição | 1994 a 2026, cerca de 1.059 por eleição | 1996 a 2024, cerca de 58 mil |
| Bens | desde 2006, cerca de 94% | desde 2008, cerca de 80% |
| Foto | desde 2006 | cerca de 2% |
| Campanha | 2018, 2022 e 2026 | 2020 e 2024 |
| Projetos e leis | **1 de 27 lugares** (Minas) | **1 cidade** (São Paulo, só leis) |
| Votos, presença, gastos | vazio | vazio |

## 2. O que falta, com a fonte e o teste

**Testado** = pedi e li a resposta. **Só o cabeçalho** = o arquivo existe e tem esse tamanho, mas não abri. **Não testado** = não contar com isso ainda.

Valor e esforço: alto, médio, baixo. A ordem é a de recomendação.

| # | Pergunta do eleitor | Cargo | Valor | Esforço | Risco | Fonte | Teste |
|---|---|---|---|---|---|---|---|
| 1 | Quantas pessoas trabalham para ele? Mora de graça? Gasta fora da cota? | Senador | alto | baixo | baixo | Senado, dados administrativos | **testado, funciona** |
| 2 | O que prometeu? | Presidente, governador | alto | baixo | baixo | TSE, propostas de governo | **testado, 83 de 84 eleitos** |
| 3 | O que apresentou e virou lei? | Deputado estadual | alto | médio | médio | Assembleias que usam o sistema SAPL | **testado, 8 estados** |
| 4 | Fez obra? Depende de Brasília? | Governador, prefeito de capital | alto | médio | baixo | Tesouro (Siconfi) | **testado** |
| 5 | Para onde mandou dinheiro antes? Quanto custou? | Deputado | médio | médio | baixo | Portal da Transparência e Câmara | **testado** |
| 6 | O que prometeu? | Prefeito | alto | médio | médio | TSE, propostas de governo | **testado**; falta guardar o código da cidade no TSE |
| 7 | O que apresentou? | Vereador de capital ou cidade grande | médio | médio | médio | Câmaras que usam o SAPL | **testado, 7 cidades** |
| 8 | Fez obra? Depende de Brasília? | Prefeito das demais cidades | médio | baixo, depois da 4 | baixo | Tesouro (Siconfi) | **testado**; milhares de consultas |
| 9 | As contas estão em ordem? (nota do Tesouro) | Governador, prefeito | médio | médio | médio | Capag | **testada a lista**; estados em arquivos de cerca de 1 KB, cidades de 21 a 24,5 MB |
| 10 | O que apresentou e gastou? | Deputado distrital | médio | médio | alto | Câmara Legislativa do DF | **testado**; gastos de 2013 a 11/2026, mas projetos só até 2020 no arquivo aberto |
| 11 | O que apresentou? | Deputado estadual de PE | médio | médio | médio | Dados abertos da Alepe | **testado**; projetos com autor, só pelo nome |
| 12 | A cidade ficou mais segura? (roubos e furtos) | Governador, prefeito | médio | médio | médio | Ministério da Justiça | **só o cabeçalho**: 24,9 MB por ano |
| 13 | Quanto viaja? | Presidente e ministros | médio | alto | médio | Portal da Transparência, viagens | **só o cabeçalho**: 148 MB (2026), 131 MB (2019) |
| 14 | Quanto gasta no cartão? | Presidente | baixo | baixo | **alto** | Portal da Transparência, cartão | **testado: não vale**, veja abaixo |
| 15 | Tem vaga em creche? | Prefeito | alto | não medido | não medido | Inep | página abre; **arquivo não testado** |
| 16 | As crianças estão vacinadas? | Prefeito | alto | não medido | não medido | Ministério da Saúde | documentação abre; **dado não testado** |
| 17 | Tem água e esgoto? | Prefeito | alto | não medido | não medido | Ministério das Cidades (Sinisa) | página de 2026 abre; **arquivo não testado** |
| 18 | O que apresentou? | Estadual de SP, RJ, CE, PR | alto | não medido | alto | Assembleias | **falhou** |

### Detalhe das fontes

**Senado, dados administrativos**
- Endereço: `https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/{código}/recursos-utilizados?ano=2026`
- Traz: cota por tipo; diárias, passagens, correios e material fora da cota; se usou auxílio-moradia ou imóvel do Senado; pessoas no gabinete e nos escritórios, por tipo de vínculo.
- Testado em 2015, 2019, 2020, 2023 e 2026, com 3 senadores. Formato JSON, 1,6 KB, sem chave. Limite de uso não informado: usar um pedido por segundo.
- Ligação: o código é o mesmo que o site já usa.
- Cuidados: quem não estava no cargo volta com tudo zerado, e isso é "sem dado", não zero. O salário do senador não vem aqui.

**TSE, propostas de governo**
- Arquivos: `https://cdn.tse.jus.br/estatistica/sead/odsele/proposta_governo/proposta_governo_{ano}_{UF ou BR}.zip`
- O nome de cada PDF traz o número do candidato no TSE, o mesmo que o site já usa. Dá para ler só o índice do arquivo, sem baixar o resto.
- Eleitos encontrados: 28 de 28 em 2026, 27 de 28 em 2022 (falta MT) e 28 de 28 em 2018. Prefeitos: 5.458 de 5.527 em 2024 e 5.074 de 5.494 em 2020.
- Tamanho: não guardar os PDFs. Só os de 2026 somam 128 MB; os de prefeitos passam de 10 GB por eleição.
- Página para o visitante: `https://divulgacandcontas.tse.jus.br/divulga/#/candidato/{região}/{UF}/{código da eleição}/{número}/{ano}/{UF}`. Abri três (presidente 2022, governador de MG 2026, prefeito de São Paulo 2024) e todas têm a proposta.
- Códigos da eleição: 2018 `2022802018`, 2020 `2030402020`, 2022 `2040602022`, 2024 `2045202024`, 2026 `20322002026`.
- Cuidado: essa página recusa programas (erro 403) e só abre no navegador. O coletor deve usar o índice dos arquivos, nunca ela. O código de uma eleição nova precisa de um caminho automático; se não houver, o site aponta para a página inicial do TSE.

**Assembleias e câmaras com SAPL**
- Endereço: `https://sapl.al.{uf}.leg.br/api/`. Um só coletor serve para todas. JSON, até 100 itens por página, sem chave. Limite não informado: um pedido por segundo em cada casa.
- Pessoas ligadas pelo nome, com uma regra simples, entre os eleitos de 2022:

| Estado | Ligados | Projetos de lei em 2026 | Leis de 2025 ligadas ao projeto | Autor vem junto do projeto |
|---|---|---|---|---|
| AC | 22 de 24 | 266 | não publica | sim |
| AL | 27 de 27 | 422 | 486 | sim |
| AM | 24 de 24 | 715 | 837 | sim |
| PB | 35 de 36 | 1.841 | 988 | sim |
| PI | 29 de 30 | 203 | 449 | sim |
| RO | 24 de 24 | 383 | 939 | sim |
| RR | 24 de 24 | 197 | 420 | sim |
| TO (projetos só de 2020 em diante) | 24 de 24 | não medido | 332 | sim |

- No AM e na PB é preciso ler a lista inteira de autorias: cerca de 800 e 1.450 páginas na primeira vez (13 e 24 minutos). O filtro por ano dessa lista é ignorado pelo sistema, sem avisar.
- Mato Grosso tem o sistema, mas vazio. Nos outros 17 estados o endereço padrão não funcionou; o DF tem dados próprios (linha 10).
- Voto por deputado existe no AM, PB, PI e RO com registros de 2026; no AC há poucos e em AL pararam. Presença também é desigual. Ficam para depois.
- Câmaras: João Pessoa 29 de 29 ligados, Natal 29 de 29, Rio Branco 20 de 21, Boa Vista 21 de 23, Campinas 30 de 33, Fortaleza 38 de 43, Porto Velho 20 de 23.

**Tesouro (Siconfi)**
- Endereço: `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo`, relatório do 6º bimestre, anexo 01. Uma consulta traz receita e investimento de um lugar em um ano. 116 a 251 KB, sem chave; o site já respeita um pedido por segundo.
- Testado: Minas Gerais 2015, Belo Horizonte 2025 e Abadia dos Dourados (MG) 2025.
- Cuidados: cidade pequena usa outro nome de relatório ("RREO Simplificado"); sem isso a resposta vem vazia. Escolher as linhas pelo código da conta, porque o mesmo nome se repete.
- Conferência possível: a declaração anual (`dca`, anexos I-C e I-D) traz os mesmos itens. Em Abadia os dois deram R$ 4.236.444,35 de investimento. **Em Belo Horizonte os valores são de anos diferentes e não foram comparados.**
- Ligação: código do IBGE, já usado no site.

**Emendas e custo de mandatos anteriores**
- Emendas: o arquivo que o site já baixa (47,5 MB) vai de 2015 a 2026. Com nome idêntico já aparecem 541 de 613 deputados da 56 e 561 de 623 da 55. No mandato atual, pelo mesmo teste, são 545 de 649.
- Custo: `https://www.camara.leg.br/deputados/{id}?ano={ano}`, a página que o site já lê. Testada em 2012, 2016 e 2019: em 2016 e 2019 há equipe, moradia e salário. Em 2012 há equipe e verba, mas salário e auxílio-moradia dizem "Não há dado". São cerca de 2.500 páginas por mandato.
- Eleição de 2018 (bens, votos, campanha): pediria cerca de 720 MB, segundo o parecer anterior. Fora das cinco por isso.

**Descartadas ou com problema**
- Cartão da Presidência: em outubro de 2026, 1.057 de 1.109 linhas eram sigilosas (95%). Mostraria quase nada e daria impressão errada.
- Portal da Transparência por consulta (não por arquivo): exige chave.
- Assembleias: SP com erro 503 em dois dias diferentes; RJ entra em laço; CE e PR deram 404 em endereços que tentei adivinhar. Verbas da assembleia de MG: acesso negado.
- Arquivo de gastos da Câmara do DF traz **CPF**: se um dia entrar, o coletor precisa descartá-lo na leitura.
- Nota fiscal de estados e cidades, agenda, ministros, projetos do governador: sem fonte nacional única encontrada.

## 3. As 5 primeiras

Cada uma cabe em uma sessão. Em todas: atualização automática semanal ou noturna, falha da fonte não apaga o dado anterior, dado ausente nunca vira zero, e a tela funciona em 375 px.

### 1. Senadores: equipe, moradia e gastos fora da cota
- **Objetivo:** mostrar quantas pessoas trabalham para o senador, se usa moradia paga pelo Senado e quanto gasta além da cota.
- **Por que primeiro:** o próprio site diz que "salário e equipe ainda não entram". Fonte excelente e ligação exata.
- **Fonte:** Senado, dados administrativos (cerca de 430 pedidos para o mandato atual, uns 8 minutos).
- **Arquivos:** `collector/senado.py`, `web/data/senado/`, `web/senado.js`, os avisos em `web/app.js` e `.github/workflows/update-data.yml`.
- **Cuidado:** o passo do Senado na rotina semanal tem limite de 15 minutos e isto soma uns 8. Medir e, se preciso, buscar só o ano atual depois da primeira carga.
- **Fora:** salário e mandatos anteriores.
- **Pronto quando:** os 81 em exercício têm equipe e moradia, ou aviso de que faltam; 3 conferidos com a página do Senado; o texto antigo saiu; a rotina semanal atualiza.

### 2. Programa de governo do presidente e dos governadores
- **Objetivo:** um botão no perfil, "O que prometeu", que abre a proposta registrada no TSE.
- **Fonte:** índice dos arquivos de propostas do TSE, 2018, 2022 e 2026.
- **Arquivos:** coletor novo e pequeno em `collector/`, um JSON em `web/data/eleitos/`, `web/eleitos.js`, `web/governo.js` e `.github/workflows/update-data.yml`.
- **Fora:** guardar PDFs, resumir ou avaliar promessas, prefeitos.
- **Pronto quando:** 83 de 84 eleitos têm o botão; o que ficou sem arquivo diz isso; 5 links abertos à mão; está definido e testado como o código da eleição de 2030 entra sozinho.

### 3. Deputados estaduais: projetos e leis em mais 8 estados
- **Objetivo:** sair de 1 para 9 estados com o trabalho do mandato.
- **Fonte:** SAPL de AC, AL, AM, PB, PI, RO, RR e TO.
- **Arquivos:** `collector/casas.py` (um leitor só para todas), `web/data/casas/`, `web/casas.js` e `.github/workflows/update-data.yml`.
- **Como:** começar por RO e PI, mostrar um perfil pronto e só então ligar os outros. AM e PB por último: a primeira leitura leva uns 37 minutos e o passo da rotina tem limite de 20, então ela precisa ser feita à parte, e a rotina busca só o que é novo. O coletor hoje recusa casa sem nenhuma lei; para o AC, precisa aceitar.
- **Fora:** voto, presença, vereadores e comparação entre estados, porque cada casa conta de um jeito.
- **Pronto quando:** cada estado liga pelo menos 90% dos eleitos de 2022, sem ligação duvidosa; 2 pessoas por estado conferidas na página da assembleia; no AC a tela diz que as leis não são publicadas; uma casa fora do ar não derruba as outras; a troca para os eleitos de 2026 acontece sozinha.

### 4. Estados e capitais: investimento e arrecadação própria
- **Objetivo:** responder "quanto foi para obras e equipamentos" e "quanto do dinheiro o lugar arrecada sozinho", por habitante e ao longo do mandato.
- **Fonte:** Siconfi, relatório do 6º bimestre, 2015 a 2025 (cerca de 580 consultas, uns 10 minutos).
- **Arquivos:** `collector/contas.py`, `web/data/contas/`, `web/contas.js`.
- **Fora:** as demais cidades, que entram depois da fila atual, e a nota do Tesouro.
- **Pronto quando:** 27 estados e 26 capitais têm os anos publicados; 4 lugares batem com a declaração anual do mesmo ano; valores repetidos entre órgãos do próprio governo não contam duas vezes; a fila das cidades não atrasa mais que uma noite.

### 5. Deputados: dinheiro dos mandatos de 2015 a 2022
- **Objetivo:** quem já teve outro mandato mostra também para onde mandou emendas e quanto custou a equipe.
- **Fonte:** o arquivo de emendas já usado e as páginas da Câmara já lidas.
- **Arquivos:** `collector/emendas.py`, `collector/custo.py`, `.github/workflows/mandatos-antigos.yml`, `web/app.js`, `web/legislatura.js`, `web/data/55/`, `web/data/56/`.
- **Como:** primeiro a 56, conferir, depois a 55.
- **Cuidados:** a tela fala no presente ("Hoje são N pessoas") e precisa mudar para o passado; o leitor da Câmara só reconhece "Faz uso" de imóvel, e página antiga diz "Fez uso".
- **Fora:** senadores, eleição de 2018, mandatos antes de 2015 e o comparador.
- **Pronto quando:** pelo menos 80% dos deputados da 56 e da 55 têm emendas ligadas; emenda herdada de outro continua separada; 3 pessoas por mandato conferidas na fonte; o perfil antigo mostra os blocos com texto no passado.
- **Atualização:** a rotina de mandatos antigos é manual e não buscava emendas nem custo; agora busca. Ela regrava a pasta a partir do que já está no repositório, então não apaga esses dados. O custo não muda mais; os pagamentos atrasados de emendas devem entrar pela rotina semanal, que já baixa o arquivo.

**Depois delas:** programa dos prefeitos, vereadores das 7 cidades com SAPL e investimento nas demais cidades. Antes de prometer creche, vacina e água por cidade, é preciso testar os arquivos.

## 4. Fora do MVP: perguntas para você

Nada aqui está aprovado nem conta nas cinco.

- **Comissões:** a Câmara publica tudo em um arquivo de 4,6 MB por mandato (só vi o cabeçalho). Quer rever, já que boa parte do trabalho acontece nelas?
- **Processos:** a consulta do TCU que tentei não respondeu, e o risco de ligar a pessoa errada é alto. Mantemos fora?
- **Discursos, frentes e notas de entidades:** não vi motivo novo para mudar. Mantemos fora?

## 5. Observações da medição

- Voto com o partido no mandato atual existe só para 45% dos deputados, contra 96% no anterior. Pode ser regra do site ou falha; não investiguei, porque a revisão dos números é de outra sessão.
- Nenhum arquivo grande foi baixado, nenhuma conta ou chave foi criada.
