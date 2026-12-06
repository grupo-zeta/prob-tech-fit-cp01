# Apresentação do Compasso (pitch)

`apresentacao-compasso.html` é um arquivo **único e autocontido**: abre em
qualquer navegador (até sem internet) e já traz as telas embutidas em base64.
É a versão para baixar e repassar.

## Como usar

- `←` `→` (ou clique nas laterais) navega; `R` abre o roteiro de fala; `P` abre
  o diálogo de impressão (dá para "Salvar como PDF", formato A4 paisagem).
- Clique em qualquer tela do app dentro dos slides para ampliar.
- Funciona em `file://`, então basta dar dois cliques no arquivo.

## Conteúdo (12 slides)

1. Capa — "Seu ritmo. Não uma régua."
2. Persona — Marina, analista de dados (credibilidade e representatividade).
3. Problema — o custo invisível no dia dela (relevância dos prejuízos).
4. Insight — a virada: falta feedback no ritmo certo.
5. Como funciona — previsão → desempenho → autorreflexão, entradas/motor/saídas.
6. Diferencial — comparação honesta com timer, rastreador, bloqueador e relógio.
7. Interface — três telas principais, estética clara e silenciosa.
8. Presença discreta — widget e visão local (privacidade por design).
9. Tecnologia — encaixe, tempo real, performance e integração.
10. O que já existe — produto construído + o que falta para escalar.
11. Oportunidade — por que agora e para quem.
12. Fechamento — "Menos culpa. Mais ritmo."

Os critérios da banca aparecem na narrativa (persona, valor, funcionamento,
estética, interação, demonstração), sem perguntas e respostas explícitas.

## Editar

- `fonte.html` — o roteiro/HTML com marcadores `{{IMG_*}}` no lugar das telas.
- `build.mjs` — troca os marcadores pelas imagens de `../front-compasso/telas`
  (redimensionadas para 1000 px e convertidas em JPEG) e regrava o arquivo final.

```sh
cd prob-tech-fit-cp01/apresentacao
/home/opencode/projects/config/smartcounter/bin/sc node build.mjs
```

As telas usadas: `02-cronometro-preferencias` (foco), `03-desempenho`,
`01-autorreflexao`, `06-modo-widget` e `12-visao-local-sinais`.

## Pendências para a versão final

- Confirmar números e textos com o time (versão 4.2 Pro, limites e nomes).
- Substituir as telas Stitch por capturas reais do app rodando, se preferir.
- Gerar o PDF pelo próprio botão (ou por um navegador headless no CI).
