/* Compasso 4.2 PRO · Voz & Diálogo (Web Speech API pt-BR + Motor Local / Ollama · Inkling 2 Mini)
   Permite controlar o Compasso por comando de voz mãos-livres e conversar sobre foco,
   gatilhos e próximo bloco 100% localmente (zero credenciais externas). */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const HISTORY_MAX = 10;

  let recognition = null;
  let listening = false;
  let busy = false;
  let history = [];
  let speakReplies = true;

  try {
    const savedSpeak = localStorage.getItem('compasso.voiceSpeak');
    if (savedSpeak !== null) speakReplies = JSON.parse(savedSpeak);
  } catch (_) {}

  function norm(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function stopSpeaking() {
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  function speak(text) {
    if (!speakReplies || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'pt-BR';
      utter.rate = 1.04;
      utter.pitch = 1.0;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const ptVoice = voices.find((v) => /pt[-_]BR/i.test(v.lang)) || voices.find((v) => /^pt/i.test(v.lang));
      if (ptVoice) utter.voice = ptVoice;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function setStatus(text, isListening = false) {
    const el = $('voiceTranscript');
    if (el) {
      el.textContent = text;
      el.classList.toggle('is-listening', isListening);
    }
    const micBtn = $('voiceMicBtn');
    if (micBtn) {
      micBtn.classList.toggle('is-listening', isListening);
      micBtn.setAttribute('aria-pressed', String(isListening));
      micBtn.textContent = isListening ? '⏹ Ouvindo… (clique p/ parar)' : '🎙 Falar comando ou pergunta';
    }
  }

  function appendMessage(role, text, metaLabel) {
    const stream = $('voiceMessages');
    if (!stream) return;
    const item = document.createElement('div');
    item.className = `voice-msg voice-msg--${role}`;

    const body = document.createElement('p');
    body.textContent = text;
    item.append(body);

    if (role === 'assistant') {
      const foot = document.createElement('div');
      foot.className = 'voice-msg-meta';
      const tag = document.createElement('span');
      tag.textContent = metaLabel || 'Compasso Local';
      foot.append(tag);

      if (window.speechSynthesis) {
        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'voice-replay-btn';
        playBtn.title = 'Ouvir resposta';
        playBtn.textContent = '🔊 Ouvir';
        playBtn.onclick = () => {
          const prev = speakReplies;
          speakReplies = true;
          speak(text);
          speakReplies = prev;
        };
        foot.append(playBtn);
      }
      item.append(foot);
    }

    stream.append(item);
    stream.scrollTop = stream.scrollHeight;
  }

  function selectScenarioByKey(key, label) {
    const btn = document.querySelector(`[data-study-scenario="${key}"]`);
    if (btn) btn.click();
    window.__compassoBridge?.setTab?.('focus');
    return `Cenário alterado para ${label}. O diagnóstico pedagógico e os gatilhos já foram ajustados.`;
  }

  /**
   * Comandos de voz diretos mãos-livres (executam ações reais na interface do Compasso).
   */
  function tryExecuteVoiceCommand(rawText) {
    const q = norm(rawText);
    const bridge = window.__compassoBridge || {};

    if (/\b(respirar|respiracao|pausa guiada|pausa de respiracao|acalmar)\b/.test(q) && !/\b4[\s-]*4[\s-]*4\b/.test(q)) {
      $('voiceDialog')?.close();
      const btn = document.querySelector('[data-sessao="1"]');
      if (btn) btn.click();
      return 'Abrindo sua pausa de respiração guiada de 1 minuto.';
    }
    if (/\b4[\s-]*4[\s-]*4\b/.test(q)) {
      $('voiceDialog')?.close();
      $('breatheToggle')?.click();
      return 'Abrindo a micropausa respiratória 4-4-4.';
    }
    if (/\b(pausar|pausa)\b/.test(q) && /\b(estudo|sessao|foco|agora|monitoramento)\b/.test(q)) {
      if ($('pause') && !$('pause').disabled) {
        $('pause').click();
        return 'Sessão de estudo pausada. Quando quiser continuar, diga "retomar estudo".';
      }
      return 'Não há sessão ativa rodando no momento para pausar.';
    }
    if (/\b(retomar|continuar|iniciar|comecar)\b/.test(q) && /\b(estudo|sessao|foco|bloco)\b/.test(q)) {
      const st = bridge.getState?.();
      if (st?.active && st?.paused) {
        $('pause')?.click();
        return 'Sessão retomada! Bom bloco de estudo.';
      }
      if (!st?.active) {
        $('start')?.click();
        return 'Iniciando novo bloco de estudo no Compasso.';
      }
      return 'Seu estudo já está ativo e em acompanhamento contínuo.';
    }
    if (/\b(concluir|encerrar|finalizar)\b/.test(q) && /\b(estudo|sessao|bloco)\b/.test(q)) {
      if ($('finish') && !$('finish').disabled) {
        $('finish').click();
        return 'Sessão concluída e salva localmente no histórico.';
      }
      return 'Nenhuma sessão ativa para concluir agora.';
    }
    if (/\b(exportar|baixar|gerar)\b/.test(q) && /\b(pdf|relatorio)\b/.test(q)) {
      if (typeof bridge.exportPdf === 'function') {
        bridge.exportPdf();
        return 'Gerando e baixando o relatório executivo em PDF agora.';
      }
      $('pdf')?.click();
      return 'Exportando o relatório em PDF.';
    }
    if (/\b(modo|ativar|desativar|silenciar)\b/.test(q) && /\b(aula|reuniao|smart pause|silencioso)\b/.test(q)) {
      $('smartPauseChip')?.click();
      const on = Boolean(window.compassoSmartPause);
      return on
        ? 'Modo Aula e Reunião ativado. Os avisos do Mentor foram silenciados até você encerrar.'
        : 'Modo Aula e Reunião desativado. Os alertas inteligentes voltaram ao normal.';
    }
    if (/\b(modo|cenario)\b/.test(q) && /\bprogramacao|codigo|ide\b/.test(q)) {
      return selectScenarioByKey('programming', 'Programação');
    }
    if (/\b(modo|cenario)\b/.test(q) && /\bleitura|livro|pdf|artigo\b/.test(q)) {
      return selectScenarioByKey('reading', 'Leitura');
    }
    if (/\b(modo|cenario)\b/.test(q) && /\bexercicio|exercicios|lista|prova\b/.test(q)) {
      return selectScenarioByKey('exercises', 'Exercícios');
    }
    if (/\b(modo|cenario)\b/.test(q) && /\bescrita|tcc|redacao|monografia\b/.test(q)) {
      return selectScenarioByKey('writing', 'Escrita / TCC');
    }
    if (/\b(abrir|mostrar|ir para)\b/.test(q) && /\bdesempenho|relatorio\b/.test(q)) {
      bridge.setTab?.('report');
      $('voiceDialog')?.close();
      return 'Abrindo a aba 2 · Desempenho.';
    }
    if (/\b(abrir|mostrar|ir para)\b/.test(q) && /\bmelhoria|gatilho|gatilhos|autorreflexao\b/.test(q)) {
      bridge.setTab?.('insights');
      $('voiceDialog')?.close();
      return 'Abrindo a aba 3 · Melhoria e gatilhos.';
    }
    if (/\b(abrir|mostrar|ir para)\b/.test(q) && /\bestudo|painel\b/.test(q)) {
      bridge.setTab?.('focus');
      $('voiceDialog')?.close();
      return 'Abrindo a aba 1 · Estudo.';
    }
    if (/\b(abrir|modo|ativar)\b/.test(q) && /\b(relogio|widget)\b/.test(q)) {
      $('voiceDialog')?.close();
      bridge.setWidgetMode?.(true);
      return 'Alternando para o Widget Relógio flutuante.';
    }
    if (/\b(abrir|mostrar|ir para)\b/.test(q) && /\b(mentor|reeducacao|cientific|pratica)\b/.test(q)) {
      $('voiceDialog')?.close();
      window.CompassoMentor?.open?.('fatigue');
      return 'Abrindo o Mentor Científico de Reeducação Cognitiva.';
    }
    if (/\b(recuperacao ativa|estacionamento|hipotese)\b/.test(q)) {
      const proto = /recuperacao/.test(q) ? 'recall' : /estacionamento/.test(q) ? 'fragmentation' : 'stuck';
      $('voiceDialog')?.close();
      window.CompassoMentor?.open?.(proto);
      return 'Abrindo a micro-prática científica guiada para você.';
    }
    if (/\b(ativar|ligar|desligar|desativar)\b/.test(q) && /\bcamera|visao\b/.test(q)) {
      $('cameraToggle')?.click();
      return 'Alternando a câmera de visão computacional local.';
    }
    return null;
  }

  async function refreshLocalModels() {
    const badge = $('voiceEngineBadge');
    const select = $('voiceModelSelect');
    const hint = $('voiceOllamaHint');
    const bridge = window.__compassoBridge;
    if (!bridge?.api) return;
    try {
      const res = await bridge.api('coach_models', {});
      const models = Array.isArray(res.models) ? res.models : [];
      if (select) {
        const current = select.value || 'inkling-2-mini';
        const opts = [
          { value: 'inkling-2-mini', label: 'Automático · Ollama (inkling-2-mini / local)' },
          { value: 'local', label: 'Somente Motor Local SRL (instantâneo)' },
        ];
        models.forEach((m) => {
          if (!opts.some((o) => o.value === m)) {
            opts.push({ value: m, label: `Ollama local · ${m}` });
          }
        });
        select.replaceChildren(...opts.map((o) => new Option(o.label, o.value)));
        if ([...select.options].some((o) => o.value === current)) select.value = current;
      }
      if (res.available && models.length) {
        const hasInkling = models.some((m) => /inkling/i.test(m));
        if (badge) badge.textContent = hasInkling ? 'Ollama · Inkling 2 Mini' : `Ollama · ${models[0]}`;
        if (hint) {
          hint.textContent = hasInkling
            ? 'Ollama local ativo com Inkling 2 Mini (Thinking Machines) em 127.0.0.1:11434 · 0 bytes externos.'
            : `Ollama local ativo (${models.join(', ')}). Para usar o Inkling 2 Mini localmente: ollama pull inkling-2-mini`;
        }
      } else {
        if (badge) badge.textContent = 'Motor Local · 100% offline';
        if (hint) {
          hint.textContent = 'Motor pedagógico local ativo (0 credenciais). Opcional: instale Ollama e rode "ollama pull inkling-2-mini" para diálogo generativo local.';
        }
      }
    } catch (_) {
      if (badge) badge.textContent = 'Motor Local · 100% offline';
    }
  }

  function localBrowserFallbackReply(text, rep, ped) {
    const q = norm(text);
    const total = Number(rep?.total || 0);
    const mins = Math.floor(total / 60);
    const secs = Math.floor(total % 60);
    const dur = mins ? `${mins}m ${secs}s` : `${secs}s`;
    const cats = rep?.categories || {};
    const focusPct = total ? Math.round((100 * ((cats.focus || 0) + (cats.study || 0))) / total) : 0;
    const distPct = total ? Math.round((100 * (cats.distraction || 0)) / total) : 0;
    const switches = Number(rep?.window_switches || rep?.switches || 0);
    const scenario = ped?.scenario?.label || 'Estudo';
    const topApp = rep?.apps?.[0]?.app || 'nenhum app registrado ainda';
    const triggers = ped?.triggers || [];
    const firstTrigger = triggers.find((t) => t.detected) || triggers[0];

    if (/gatilho|melhorar|atrapalh|evitar|desvio/.test(q) && firstTrigger) {
      return `No cenário ${scenario}, observe "${firstTrigger.title}". Como evitar na prática: ${firstTrigger.avoid}`;
    }
    if (/plano|bloco|proximo|dica|estrategia/.test(q)) {
      return `Para o próximo bloco em ${scenario}: escolha uma única entrega de 15–25 min, deixe o celular fora do campo visual e faça 1 min de respiração guiada se notar cansaço.`;
    }
    if (/distr|whatsapp|celular|troca|dispers/.test(q)) {
      return `Hoje foram ${switches} trocas de janela e ${distPct}% em distração (app mais usado: ${topApp}). Responder mensagens apenas nos intervalos reduz o resíduo de atenção.`;
    }
    return `Em ${scenario}, você registrou ${dur} hoje (${focusPct}% foco/estudo, ${distPct}% distração e ${switches} trocas de janela). Você pode perguntar sobre seus gatilhos, pedir um plano para o próximo bloco ou dar comandos como "respirar" e "exportar PDF".`;
  }

  async function sendPrompt(rawText) {
    const text = String(rawText || '').trim();
    if (!text || busy) return;

    appendMessage('user', text);
    const input = $('voiceInput');
    if (input) input.value = '';

    // 1. Verifica primeiro se é um comando de voz/ação direta na interface
    const cmdReply = tryExecuteVoiceCommand(text);
    if (cmdReply) {
      appendMessage('assistant', cmdReply, 'Comando executado');
      speak(cmdReply);
      return;
    }

    // 2. Diálogo pedagógico local (com Ollama / Inkling 2 Mini se disponível, ou motor SRL local)
    const bridge = window.__compassoBridge;
    const rep = bridge?.getReport?.();
    const st = bridge?.getState?.();
    const autoP = bridge?.getAutoProfile?.();
    const ped = window.CompassoPedagogy?.snapshot?.(rep, st, autoP, window.compassoVision) || null;

    if (!bridge?.api) {
      const reply = localBrowserFallbackReply(text, rep, ped);
      appendMessage('assistant', reply, 'Motor Local SRL');
      speak(reply);
      return;
    }

    busy = true;
    setStatus('Pensando localmente…', false);
    try {
      const chosenModel = $('voiceModelSelect')?.value || 'inkling-2-mini';
      const preferOllama = chosenModel !== 'local';

      const res = await bridge.api('coach_chat', {
        message: text,
        model: chosenModel,
        prefer_ollama: preferOllama,
        history: history.slice(-6),
        scenario: ped?.scenario?.label || 'Estudo',
        positives: (ped?.positives || []).map((p) => `${p.title}: ${p.detail}`),
        negatives: (ped?.negatives || []).map((n) => `${n.title}: ${n.detail}`),
        active_triggers: (ped?.triggers || [])
          .filter((t) => t.detected)
          .concat((ped?.triggers || []).filter((t) => !t.detected))
          .slice(0, 3)
          .map((t) => ({ title: t.title, avoid: t.avoid })),
      });

      const reply = res.reply || localBrowserFallbackReply(text, rep, ped);
      const engineLabel = res.engine === 'ollama' ? `Ollama · ${res.model}` : 'Motor Local SRL';
      if ($('voiceEngineBadge')) $('voiceEngineBadge').textContent = engineLabel;
      appendMessage('assistant', reply, engineLabel);
      history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
      if (history.length > HISTORY_MAX * 2) history = history.slice(-HISTORY_MAX * 2);
      speak(reply);
    } catch (_) {
      const reply = localBrowserFallbackReply(text, rep, ped);
      if ($('voiceEngineBadge')) $('voiceEngineBadge').textContent = 'Motor Local SRL';
      appendMessage('assistant', reply, 'Motor Local SRL');
      history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
      speak(reply);
    } finally {
      busy = false;
      setStatus(SpeechRec ? 'Pronto · clique no microfone ou digite abaixo.' : 'Microfone Web Speech indisponível neste navegador — digite sua pergunta abaixo.', false);
    }
  }

  function startListening() {
    if (!SpeechRec) {
      setStatus('Reconhecimento de voz (Web Speech API) não suportado neste navegador — use Chrome/Edge ou digite abaixo.', false);
      return;
    }
    if (listening && recognition) {
      recognition.stop();
      return;
    }
    stopSpeaking();
    try {
      recognition = new SpeechRec();
      recognition.lang = 'pt-BR';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalText = '';
      recognition.onstart = () => {
        listening = true;
        setStatus('Ouvindo em português… fale seu comando ou pergunta.', true);
      };
      recognition.onresult = (ev) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalText += piece;
          else interim += piece;
        }
        setStatus(`"${(finalText + interim).trim()}"`, true);
      };
      recognition.onerror = (ev) => {
        listening = false;
        const msg = ev.error === 'not-allowed'
          ? 'Permissão de microfone bloqueada. Libere o microfone no navegador ou digite abaixo.'
          : ev.error === 'no-speech'
          ? 'Nenhuma fala detectada. Tente novamente mais perto do microfone.'
          : `Erro no microfone (${ev.error}). Você pode digitar normalmente abaixo.`;
        setStatus(msg, false);
      };
      recognition.onend = () => {
        listening = false;
        setStatus('Pronto · clique no microfone ou digite abaixo.', false);
        const spoken = finalText.trim();
        if (spoken) sendPrompt(spoken);
      };
      recognition.start();
    } catch (err) {
      listening = false;
      setStatus(`Não foi possível iniciar o microfone: ${err?.message || err}`, false);
    }
  }

  function initVoiceCoach() {
    const openBtn = $('voiceCoachBtn');
    const dlg = $('voiceDialog');
    if (!openBtn || !dlg) return;

    const closeBtn = $('closeVoiceDialog');
    const micBtn = $('voiceMicBtn');
    const form = $('voiceForm');
    const speakChk = $('voiceSpeakToggle');

    if (speakChk) {
      speakChk.checked = speakReplies;
      speakChk.addEventListener('change', () => {
        speakReplies = !!speakChk.checked;
        try { localStorage.setItem('compasso.voiceSpeak', JSON.stringify(speakReplies)); } catch (_) {}
        if (!speakReplies) stopSpeaking();
      });
    }

    openBtn.addEventListener('click', () => {
      if (!dlg.open) {
        dlg.showModal();
        refreshLocalModels();
        if ($('voiceMessages') && !$('voiceMessages').children.length) {
          appendMessage(
            'assistant',
            'Olá! Posso executar comandos de voz (ex.: "respirar", "modo programação", "exportar PDF") ou conversar sobre seu foco e gatilhos usando IA 100% local (compatível com Ollama e Inkling 2 Mini).',
            'Compasso Voz & Diálogo'
          );
        }
      }
    });

    closeBtn?.addEventListener('click', () => {
      if (listening && recognition) try { recognition.stop(); } catch (_) {}
      stopSpeaking();
      dlg.close();
    });

    dlg.addEventListener('close', () => {
      if (listening && recognition) try { recognition.stop(); } catch (_) {}
      stopSpeaking();
    });

    micBtn?.addEventListener('click', startListening);

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      sendPrompt($('voiceInput')?.value || '');
    });

    dlg.querySelectorAll('[data-voice-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => sendPrompt(chip.dataset.voicePrompt));
    });

    setStatus(
      SpeechRec
        ? 'Pronto · fale um comando ou pergunta em português.'
        : 'Microfone indisponível neste navegador — digite sua pergunta abaixo.',
      false
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVoiceCoach);
  } else {
    initVoiceCoach();
  }
})();
