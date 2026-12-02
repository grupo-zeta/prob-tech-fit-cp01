# Guia Técnico para o Pitch — Pontos e Sinais Captados pelo Compasso 4.2 PRO

**Resposta rápida de 15 segundos para a banca:**
O Compasso mapeia **511 pontos anatômicos em tempo real** pela webcam 100% local (**478 pontos faciais** — incluindo **10 pontos das íris** — e **33 articulações corporais**), extrai **35 pontos geométricos de controle** para calcular **19 métricas de visão + 5 estados expressivos**, e cruza isso com **9 sinais comportamentais agregados do sistema operacional** (sem keylogger e sem gravar vídeo) para disparar **4 protocolos científicos (JITAI)** e o **alerta anti-celular**.

## 1. Resumo Quantitativo (Verificado no Código-Fonte)

| Camada de Captura | Quantidade Exata | O que mede na prática | Referência |
|---|---:|---|---|
| **Pontos mapeados na Visão Computacional** | **511 pontos** | **478** pontos faciais (`468` malha facial + `10` íris) + **33** articulações do corpo (`35` conexões) | `_internal/web/vision.js`, `vision-worker.html` |
| **Pontos geométricos usados nos cálculos** | **35 pontos-chave** | **23** índices faciais únicos + **12** articulações corporais | `_internal/web/vision.js` |
| **Métricas numéricas de visão por amostra** | **19 métricas** | Presença, direção do olhar (`5` zonas), `gaze_x/y`, `head_yaw/pitch/roll`, piscadas, postura, `7` ângulos corporais, objeto | `app.py` |
| **Estados afetivos / expressão facial** | **5 estados** | `Calmo/Focado`, `Feliz`, `Abatido`, `Tenso/Frustrado`, `Cansado/Sonolento` (via **7 razões geométricas**) | `_internal/web/vision.js` |
| **Sinais comportamentais do SO (Win/macOS)** | **9 sinais** | App ativo, janela/título, `idle`, contagem de teclas, cliques, scroll, movimentos, distância e posição do mouse | `platform_runtime.py` |
| **Alertas proativos & gatilhos multimodais** | **5 alertas + 7 gatilhos** | **4** protocolos científicos (Fadiga, Fragmentação, Travamento, Recuperação Ativa) + **1** Anti-Celular + **7** métricas cruzadas | `app.py`, `science-mentor.js` |
| **Feedback humano da fase de testes** | **2 fluxos** | Validação **`✓ Acertou / ✕ Errou`** em cada alerta + **Pop-up automático pós-1h** + exportação JSON sem PII | `app.py`, `desktop_widget.py`, `pilot-feedback.js` |

## 2. Pontos Faciais de Controle (23 índices únicos dentre 478)
- **Orientação 3D da Cabeça (`yaw`, `pitch`, `roll`, `centered`):** `33, 263, 10, 152` (+ ponta do nariz `1` para o vetor HUD).
- **Olhar, Íris & Piscadas:** Olho direito (`33, 133, 159, 145` + íris `468`) e Olho esquerdo (`362, 263, 386, 374` + íris `473`). Piscada contabilizada entre `50 ms` e `800 ms` (`openness <= 0.042`).
- **Expressão Facial (5 estados via 7 razões geométricas):** `33, 263, 10, 152, 61, 291, 13, 14, 70, 105, 107, 159, 300, 334, 336, 386` → `mouthWidth`, `mouthOpen`, `smileLift`, `browDist`, `browEyeGap`, `innerBrowLift`, `eyeOpen`.

## 3. Articulações Corporais de Controle (12 índices dentre 33)
- **Ombros:** `11, 12` → `shoulder_tilt` (`< 12°`)
- **Quadris:** `23, 24` → `hip_tilt` (`< 15°`)
- **Tronco:** ponto médio `(11, 12)` → `(23, 24)` → `trunk_lean` (`< 15°`) e `posture`
- **Cotovelos:** `(11, 13, 15)` e `(12, 14, 16)` → `elbow_left`, `elbow_right`
- **Joelhos:** `(23, 25, 27)` e `(24, 26, 28)` → `knee_left`, `knee_right`

## 4. Sinais do Sistema Operacional (9 sinais agregados · 100% local)
1. `app` · 2. `window_title` / `window_id` / `window_key` · 3. `idle` · 4. `keys` (apenas contagem — zero keylogger) · 5. `clicks` · 6. `scroll` · 7. `moves` · 8. `mouse_distance` · 9. `mouse_x`, `mouse_y`.

## 5. Gatilhos e Protocolos Científicos (SRL + JITAI)
- **Alerta Anti-Celular:** rosto visível + `idle >= 7s` + (`head_pitch > 21°` ou olhar `down` com `gaze_y > 0.85` e `head_pitch > 14°`) por `>= 7s` — *Leroy (2009)*.
- **Fadiga (`fatigue`):** bloco contínuo `>= 40 min` ou postura desalinhada `>= 65%` — *Albulescu et al. (2022) / Yerkes-Dodson*.
- **Fragmentação (`fragmentation`):** `>= 18` trocas de app em `10 min` — *Leroy (2009) / Efeito Zeigarnik*.
- **Travamento / Fuga (`stuck`):** saída de estudo (`>= 2 min`) para distração (`>= 90 s`) — *Sweller (1988) / Zimmerman (2002)*.
- **Recuperação Ativa (`recall`):** retorno ao estudo após pausa `>= 5 min` — *Roediger & Karpicke (2006) / Dunlosky et al. (2013)*.
- **Smart Pause & Hobby Silencioso:** adia alertas e libera webcam em reuniões/aulas (`Zoom`, `Teams`, `Meet`, `Webex`, `OBS`) e silencia cobranças em lazer (`Steam`, `Spotify`, `Netflix`).
