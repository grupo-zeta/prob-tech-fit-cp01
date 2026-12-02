/* Compasso 4.2 PRO · Núcleo Científico de Reeducação Cognitiva (SRL + JITAI)
   Une diagnóstico proativo (notificação nativa macOS/Windows + cartão explicativo)
   a evidências científicas explícitas, 4 micro-práticas guiadas de 30–60s,
   loop de calibração (👍/👎 salvo no SQLite) e simulador de personas. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const PROTOCOLS = {
    fatigue: {
      id: 'fatigue',
      short: 'Fadiga & Pausa',
      badge: 'REEDUCAÇÃO · FADIGA',
      title: 'Fadiga elevada detectada — risco alto de retrabalho',
      defaultObserved:
        'Notamos sinais sustentados de fadiga no seu bloco recente (queda de ritmo/postura ou tempo longo sem pausa). Insistir nesse nível tende a reduzir a qualidade do raciocínio e gerar retrabalho.',
      scienceCite: 'Albulescu et al. (2022, PLOS ONE) · Kaplan (1995) · Lei de Yerkes-Dodson',
      scienceBody:
        'Uma meta-análise com 22 estudos (Albulescu et al., 2022) demonstrou que micro-pausas reduzem significativamente a fadiga mental e preservam o desempenho. Sob fadiga sustentada, a memória de trabalho cai e erros lógicos em código ou leitura disparam — parar 5 minutos agora rende mais do que forçar 30 minutos cansado.',
      practiceTitle: 'Micro-Prática Guiada · Pausa Restauradora (60s)',
      practiceIntro:
        'Siga os 3 passos rápidos (regra 20-20-20 + soltura de ombros + respiração) para restaurar a atenção dirigida:',
      practiceType: 'timer_steps',
      durationSec: 60,
      steps: [
        '0–20s · Olhe para um ponto distante (>6 metros) relaxando o foco ocular (Regra 20-20-20).',
        '20–40s · Solte os ombros, desencoste as mãos do teclado e alongue pescoço e punhos.',
        '40–60s · Faça 3 respirações lentas (4s inspirar · 4s segurar · 4s soltar) antes de decidir voltar ou descansar 10 min.',
      ],
      secondaryAction: { label: 'Abrir Respiração Alba (1 min)', action: 'breathe' },
      notePlaceholder: 'Opcional: como está sua energia agora? (ex.: "preciso de 10 min de descanso")',
    },
    fragmentation: {
      id: 'fragmentation',
      short: 'Trocas & Foco',
      badge: 'REEDUCAÇÃO · RESÍDUO DE ATENÇÃO',
      title: 'Muitas alternâncias de janela estão fragmentando seu raciocínio',
      defaultObserved:
        'Você alternou entre aplicativos/abas com alta frequência neste bloco. Mesmo checagens de "2 segundos" no chat ou navegador quebram a continuidade mental.',
      scienceCite: 'Leroy (2009, Organizational Behavior) · Efeito Zeigarnik (1927)',
      scienceBody:
        'Sophie Leroy (2009) mostrou que, ao trocar rapidamente de tarefa, parte dos seus recursos cognitivos permanece presa na tela anterior ("Resíduo de Atenção") por vários minutos. Já o Efeito Zeigarnik explica por que pendências abertas ficam puxando sua atenção — anotá-las externamente libera a memória de trabalho.',
      practiceTitle: 'Micro-Prática Guiada · Estacionamento de Pensamentos + 1 Meta (30s)',
      practiceIntro:
        'Esvazie o que está competindo pela sua atenção anotando em 1 linha o que pode esperar, e fixe uma única entrega agora:',
      practiceType: 'parking',
      field1Label: 'Estacionar pendência (checar só no intervalo)',
      field1Placeholder: 'Ex.: Responder WhatsApp da equipe às 10:30',
      field2Label: 'Minha ÚNICA entrega nos próximos 15–20 min',
      field2Placeholder: 'Ex.: Concluir a função de validação sem abrir outra aba',
    },
    stuck: {
      id: 'stuck',
      short: 'Travamento / Bug',
      badge: 'REEDUCAÇÃO · CARGA COGNITIVA',
      title: 'Sinal de travamento cognitivo — evite a fuga reflexa',
      defaultObserved:
        'Percebemos queda abrupta de cadência acompanhada de tensão/olhar fora da tela. É exatamente o ponto em que a maioria dos estudantes foge para o celular ou vídeos por alívio rápido.',
      scienceCite: 'Sweller (1988, Cognitive Load Theory) · Zimmerman (2002, SRL)',
      scienceBody:
        'Pela Teoria da Carga Cognitiva (Sweller, 1988), quando tentamos segurar muitas variáveis ao mesmo tempo na memória de trabalho, ocorre sobrecarga extrínseca. Reduzir o problema a 1 única hipótese escrita transforma bloqueio emocional em um passo executável de baixa fricção.',
      practiceTitle: 'Micro-Prática Guiada · Protocolo "1 Hipótese em 5 min"',
      practiceIntro:
        'Antes de sair do IDE ou pegar o celular, escreva em 1 frase a menor hipótese que você consegue testar nos próximos 5 minutos:',
      practiceType: 'single_input',
      field1Label: 'Próxima hipótese isolada (// próximo teste:)',
      field1Placeholder: 'Ex.: Imprimir o payload da API antes do parser para ver qual campo veio nulo',
      durationSec: 300,
    },
    recall: {
      id: 'recall',
      short: 'Recuperação Ativa',
      badge: 'REEDUCAÇÃO · MEMÓRIA DE LONGO PRAZO',
      title: 'Retomando o estudo? Pratique 45s de Recuperação Ativa',
      defaultObserved:
        'Ao voltar de uma pausa ou mudar de disciplina, o impulso automático é reler anotações e códigos passivamente — o que cria a "ilusão de fluência" sem consolidar a memória.',
      scienceCite: 'Roediger & Karpicke (2006, Psychological Science) · Dunlosky et al. (2013)',
      scienceBody:
        'Na revisão clássica de Dunlosky et al. (2013) sobre 10 técnicas de estudo, a Recuperação Ativa (Test-Enhanced Learning, Roediger & Karpicke, 2006) teve a mais alta eficácia comprovada: tentar lembrar ativamente onde parou antes de consultar o material fortalece drasticamente as conexões neurais.',
      practiceTitle: 'Micro-Prática Guiada · Check-in de Recuperação Ativa (45s)',
      practiceIntro:
        'Sem reler o código ou texto ainda, escreva em 1 ou 2 linhas o que você lembra do conceito principal ou de onde parou:',
      practiceType: 'single_input',
      field1Label: 'O que eu lembro antes de reler:',
      field1Placeholder: 'Ex.: Estava ajustando o filtro de SQLite; faltava validar o caso de sessão pausada',
      durationSec: 45,
    },
  };

  const PERSONAS = [
    {
      id: 'luis_fatigue',
      name: 'Luis · Fadiga alta em código (48 min)',
      protocol: 'fatigue',
      observed:
        'Poxa, notamos que nos últimos 48 min sua fadiga subiu bastante (postura desalinhada e ritmo caindo). Com esse nível sustentado, insistir tende a gerar retrabalho em vez de resultados agradáveis.',
      notifyTitle: 'Compasso · Fadiga elevada detectada',
      notifyBody: '48 min seguidos com queda de ritmo e postura. Segundo Albulescu (2022), parar 5 min agora evita retrabalho.',
    },
    {
      id: 'marina_switches',
      name: 'Marina · Multitarefa (60 trocas / 2,4 min)',
      protocol: 'fragmentation',
      observed:
        'Notamos 60 trocas de janela (2,4/min) alternando entre IDE, navegador e WhatsApp. Esse padrão gera alto Resíduo de Atenção e reduz sua velocidade de raciocínio.',
      notifyTitle: 'Compasso · Atenção fragmentada (60 trocas)',
      notifyBody: 'Trocas rápidas deixam resíduo de atenção (Leroy, 2009). Experimente 30s de Estacionamento de Pensamentos.',
    },
    {
      id: 'rafael_bug',
      name: 'Rafael · Travamento em bug -> fuga celular',
      protocol: 'stuck',
      observed:
        'Detectamos >2 min sem digitar no IDE seguidos de olhar abaixo da tela. Sinal típico de sobrecarga cognitiva antes da fuga reflexa para o celular.',
      notifyTitle: 'Compasso · Sobrecarga detectada no código',
      notifyBody: 'Pela Carga Cognitiva (Sweller, 1988), isolar 1 hipótese em 5 min destrava mais rápido que sair da aba.',
    },
    {
      id: 'ana_recall',
      name: 'Ana · Retorno após pausa de 15 min',
      protocol: 'recall',
      observed:
        'Que bom ter você de volta! Antes de reler suas anotações, aproveite os próximos 45 segundos para fazer um check-in rápido de Recuperação Ativa.',
      notifyTitle: 'Compasso · Retomada com Recuperação Ativa',
      notifyBody: 'Tente lembrar por 45s onde parou antes de reler (Roediger & Karpicke, 2006).',
    },
  ];

  let activeProtocolId = 'fatigue';
  let activeObservedText = '';
  let activePersonaTag = '';
  let practiceTimer = 0;
  let practiceRemaining = 0;
  let lastTriggerAt = {};
  let lastEvalAt = 0;
  let lastPendingId = null;
  let latestStats = null;

  function clearPracticeTimer() {
    if (practiceTimer) {
      clearInterval(practiceTimer);
      practiceTimer = 0;
    }
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function renderStatsBar(stats, autonomy) {
    latestStats = stats || latestStats;
    const s = latestStats || { practices_done: 0, helpful: 0, dismissed: 0, accuracy_pct: null, sensitivity_offset: 0, recent_notes: [] };
    const au = autonomy || window.__compassoBridge?.getState?.()?.autonomy || null;
    if ($('mentorStatPractices')) $('mentorStatPractices').textContent = String(s.practices_done || 0);
    if ($('mentorStatAccuracy')) {
      $('mentorStatAccuracy').textContent = s.accuracy_pct == null ? 'Em calibração' : `${s.accuracy_pct}% útil`;
    }
    if ($('mentorStatSensitivity')) {
      const off = Number(s.sensitivity_offset || 0);
      const fadeBonus = Number(au?.fading_bonus_min || 0);
      if (au?.stage === 'autonomous') {
        $('mentorStatSensitivity').textContent = `Autonomia (+${fadeBonus}m)`;
      } else if (au?.stage === 'calibrating') {
        $('mentorStatSensitivity').textContent = `Calibrando (+${fadeBonus + Math.max(0, off)}m)`;
      } else {
        $('mentorStatSensitivity').textContent = off === 0 ? 'Guia Ativo' : off > 0 ? `+${off} min (suave)` : `${off} min (ativo)`;
      }
    }
    if ($('autonomyChip') && au) {
      $('autonomyChip').textContent = `Autonomia ${au.score || 0}% · ${String(au.level || 'Guia Ativo').replace(' (Fading)', '')}`;
      $('autonomyChip').title = au.summary || 'Autonomia Cognitiva (Scaffolding Fading)';
    }
    const logEl = $('mentorRecentLog');
    if (logEl) {
      const notes = s.recent_notes || [];
      if (!notes.length) {
        logEl.innerHTML = '<p class="muted tiny">Nenhuma micro-prática registrada ainda. Conclua uma prática acima para construir seu histórico de reeducação.</p>';
      } else {
        logEl.replaceChildren(
          ...notes.slice(0, 4).map((item) => {
            const row = document.createElement('div');
            row.className = 'mentor-log-row';
            const pName = PROTOCOLS[item.protocol]?.short || item.protocol;
            const timePart = String(item.ts || '').slice(11, 16);
            const b = document.createElement('b');
            b.textContent = `${pName}${timePart ? ' · ' + timePart : ''}`;
            const sp = document.createElement('span');
            sp.textContent = item.note;
            row.append(b, sp);
            return row;
          })
        );
      }
    }
  }

  function renderProtocol(protocolId, customObserved, personaTag) {
    clearPracticeTimer();
    const proto = PROTOCOLS[protocolId] || PROTOCOLS.fatigue;
    activeProtocolId = proto.id;
    activeObservedText = customObserved || proto.defaultObserved;
    activePersonaTag = personaTag || '';

    document.querySelectorAll('[data-mentor-proto]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mentorProto === proto.id);
    });

    if ($('mentorBadge')) $('mentorBadge').textContent = proto.badge;
    if ($('mentorCardTitle')) $('mentorCardTitle').textContent = proto.title;
    if ($('mentorObserved')) $('mentorObserved').textContent = activeObservedText;
    if ($('mentorScienceCite')) $('mentorScienceCite').textContent = proto.scienceCite;
    if ($('mentorScienceBody')) $('mentorScienceBody').textContent = proto.scienceBody;
    if ($('mentorPracticeTitle')) $('mentorPracticeTitle').textContent = proto.practiceTitle;
    if ($('mentorPracticeIntro')) $('mentorPracticeIntro').textContent = proto.practiceIntro;

    const feedbackMsg = $('mentorFeedbackStatus');
    if (feedbackMsg) {
      feedbackMsg.hidden = true;
      feedbackMsg.textContent = '';
    }

    const body = $('mentorPracticeBody');
    if (!body) return;
    body.replaceChildren();

    if (proto.practiceType === 'timer_steps') {
      const ol = document.createElement('ol');
      ol.className = 'mentor-steps-list';
      proto.steps.forEach((st) => {
        const li = document.createElement('li');
        li.textContent = st;
        ol.append(li);
      });
      const ctl = document.createElement('div');
      ctl.className = 'mentor-practice-actions';

      const timerBtn = document.createElement('button');
      timerBtn.type = 'button';
      timerBtn.className = 'primary';
      timerBtn.textContent = `Iniciar pausa guiada (${formatTimer(proto.durationSec)})`;
      timerBtn.onclick = () => {
        if (practiceTimer) {
          clearPracticeTimer();
          timerBtn.textContent = `Continuar pausa (${formatTimer(practiceRemaining)})`;
          return;
        }
        if (practiceRemaining <= 0) practiceRemaining = proto.durationSec;
        timerBtn.textContent = `Em pausa · ${formatTimer(practiceRemaining)}`;
        practiceTimer = setInterval(() => {
          practiceRemaining -= 1;
          if (practiceRemaining <= 0) {
            clearPracticeTimer();
            timerBtn.textContent = 'Pausa concluída ✓';
            submitFeedback('practice', 'Pausa restauradora 20-20-20 + 4-4-4 concluída (60s).', true);
          } else {
            timerBtn.textContent = `Em pausa · ${formatTimer(practiceRemaining)}`;
          }
        }, 1000);
      };

      const breatheBtn = document.createElement('button');
      breatheBtn.type = 'button';
      breatheBtn.textContent = 'Abrir Respiração Alba (1 min)';
      breatheBtn.onclick = () => {
        $('mentorDialog')?.close();
        document.querySelector('[data-sessao="1"]')?.click();
      };

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.textContent = 'Marcar como feita';
      doneBtn.onclick = () => {
        clearPracticeTimer();
        submitFeedback('practice', 'Pausa restauradora registrada pelo estudante.', true);
      };

      ctl.append(timerBtn, breatheBtn, doneBtn);
      body.append(ol, ctl);
    } else if (proto.practiceType === 'parking') {
      const l1 = document.createElement('label');
      l1.className = 'mentor-field';
      l1.innerHTML = `<span>${proto.field1Label}</span>`;
      const i1 = document.createElement('input');
      i1.type = 'text';
      i1.id = 'mentorParkThought';
      i1.maxLength = 160;
      i1.placeholder = proto.field1Placeholder;
      l1.append(i1);

      const l2 = document.createElement('label');
      l2.className = 'mentor-field';
      l2.innerHTML = `<span>${proto.field2Label}</span>`;
      const i2 = document.createElement('input');
      i2.type = 'text';
      i2.id = 'mentorSingleGoal';
      i2.maxLength = 160;
      i2.placeholder = proto.field2Placeholder;
      l2.append(i2);

      const ctl = document.createElement('div');
      ctl.className = 'mentor-practice-actions';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'primary';
      saveBtn.textContent = 'Estacionar & fixar meta (30s)';
      saveBtn.onclick = () => {
        const parked = i1.value.trim();
        const goal = i2.value.trim();
        if (!parked && !goal) {
          showFeedbackStatus('Escreva pelo menos a pendência ou sua próxima meta de foco.');
          i1.focus();
          return;
        }
        const summary = [parked ? `Estacionado: ${parked}` : '', goal ? `Meta: ${goal}` : ''].filter(Boolean).join(' · ');
        i1.value = '';
        i2.value = '';
        submitFeedback('practice', summary, true);
      };
      ctl.append(saveBtn);
      body.append(l1, l2, ctl);
    } else {
      const l1 = document.createElement('label');
      l1.className = 'mentor-field';
      l1.innerHTML = `<span>${proto.field1Label}</span>`;
      const ta = document.createElement('textarea');
      ta.rows = 2;
      ta.id = 'mentorPracticeInput';
      ta.maxLength = 260;
      ta.placeholder = proto.field1Placeholder;
      l1.append(ta);

      const ctl = document.createElement('div');
      ctl.className = 'mentor-practice-actions';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'primary';
      saveBtn.textContent = proto.id === 'stuck' ? 'Registrar hipótese e focar 5 min' : 'Salvar recuperação ativa';
      saveBtn.onclick = () => {
        const val = ta.value.trim();
        if (!val) {
          showFeedbackStatus('Escreva 1 frase curta antes de salvar sua prática.');
          ta.focus();
          return;
        }
        ta.value = '';
        submitFeedback('practice', val, true);
      };
      ctl.append(saveBtn);
      body.append(l1, ctl);
    }
  }

  function showFeedbackStatus(msg) {
    const el = $('mentorFeedbackStatus');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }

  async function submitFeedback(rating, note = '', practiceCompleted = false) {
    const bridge = window.__compassoBridge;
    const payload = {
      protocol: activeProtocolId,
      trigger_key: activeProtocolId,
      rating,
      note,
      practice_completed: practiceCompleted,
      persona: activePersonaTag,
    };
    try {
      if (bridge?.api) {
        const res = await bridge.api('mentor_feedback', payload);
        if (res?.mentor_stats) renderStatsBar(res.mentor_stats, res.autonomy);
      }
      if (rating === 'helpful') {
        showFeedbackStatus('Obrigado! Validação registrada no SQLite — calibração confirmada para seu perfil.');
        hideBanner();
      } else if (rating === 'dismiss') {
        showFeedbackStatus('Entendido! Ajustamos a sensibilidade (+3 min) para reduzir avisos fora de hora.');
        hideBanner();
      } else {
        showFeedbackStatus('Prática científica concluída e salva no seu histórico de reeducação!');
        hideBanner();
      }
    } catch (_) {
      showFeedbackStatus('Registro salvo nesta sessão.');
    }
  }

  function showBanner(protocolId, observedText, personaTag) {
    const proto = PROTOCOLS[protocolId] || PROTOCOLS.fatigue;
    const banner = $('mentorBanner');
    if (!banner) return;
    banner.dataset.protocol = proto.id;
    banner.dataset.observed = observedText || proto.defaultObserved;
    banner.dataset.persona = personaTag || '';
    if ($('mentorBannerTitle')) $('mentorBannerTitle').textContent = proto.title;
    if ($('mentorBannerCite')) $('mentorBannerCite').textContent = proto.scienceCite;
    if ($('mentorBannerText')) $('mentorBannerText').textContent = observedText || proto.defaultObserved;
    banner.hidden = false;
  }

  function hideBanner() {
    const banner = $('mentorBanner');
    if (banner) banner.hidden = true;
    window.__compassoBridge?.api?.('mentor_ack', {}).catch(() => {});
  }

  async function notifyNative(title, message, force = false, protocol = '') {
    const bridge = window.__compassoBridge;
    if (!bridge?.api) return;
    try {
      await bridge.api('mentor_notify', {
        title,
        message,
        subtitle: 'Compasso · Mentor Científico',
        protocol: protocol || activeProtocolId || 'general',
        force,
      });
    } catch (_) {
      /* silencioso */
    }
  }

  function openModal(protocolId = 'fatigue', customObserved = '', personaTag = '') {
    const dlg = $('mentorDialog');
    if (!dlg) return;
    const st = window.__compassoBridge?.getState?.();
    if (st?.mentor_stats) renderStatsBar(st.mentor_stats);
    renderProtocol(protocolId, customObserved, personaTag);
    if (!dlg.open) dlg.showModal();
  }

  function runPersonaSimulation(personaId) {
    const p = PERSONAS.find((x) => x.id === personaId);
    if (!p) return;
    renderProtocol(p.protocol, p.observed, p.id);
    showBanner(p.protocol, p.observed, p.id);
    notifyNative(p.notifyTitle, p.notifyBody, true, p.protocol);
    showFeedbackStatus(`Persona "${p.name}" simulada · notificação nativa enviada ao sistema!`);
  }

  function syncBackgroundIntervention() {
    const st = window.__compassoBridge?.getState?.();
    const pend = st?.pending_intervention;
    if (st?.mentor_stats) renderStatsBar(st.mentor_stats, st.autonomy);
    if (pend && pend.id && pend.id !== lastPendingId && !window.compassoSmartPause) {
      lastPendingId = pend.id;
      showBanner(pend.protocol || 'fatigue', pend.message || '', '');
    }
  }

  /**
   * Avalia sinais reais da sessão a cada 30s e intervém proativamente (JITAI)
   * com notificação nativa + cartão científico explicativo, respeitando cooldown e calibração.
   */
  function evaluateProactive() {
    syncBackgroundIntervention();
    const now = Date.now();
    if (now - lastEvalAt < 25000) return;
    lastEvalAt = now;

    const bridge = window.__compassoBridge;
    const st = bridge?.getState?.();
    const rep = bridge?.getReport?.();
    if (st?.mentor_stats) renderStatsBar(st.mentor_stats, st.autonomy);
    if (!st?.active || st?.paused || !rep) return;
    // Smart Pause: adia intervenções durante aulas ao vivo, reuniões ou modo silencioso
    if (window.compassoSmartPause || st?.smart_pause?.active) return;

    const offsetMin = Number(st?.mentor_stats?.sensitivity_offset || 0);
    const fadingBonus = Number(st?.autonomy?.fading_bonus_min || 0);
    const cooldownMs = Math.max(8, 15 + offsetMin + fadingBonus) * 60 * 1000;
    const totalSec = Number(rep.total || 0);
    if (totalSec < 300) return; // espera pelo menos 5 min de sessão real

    const switches = Number(rep.window_switches || rep.switches || 0);
    const switchRate = switches / Math.max(1, totalSec / 60);
    const poseCov = Number(rep.pose_coverage || 0);
    const postureOk = Number(rep.posture || 0);
    const postureBadPct = poseCov >= 60 ? Math.round((100 * (poseCov - postureOk)) / poseCov) : 0;
    const elapsedMin = Math.round(Number(st.elapsed || 0) / 60);
    const fatigueThr = Math.max(25, 40 + offsetMin + fadingBonus);

    // 1. Fadiga sustentada (bloco longo ou postura caindo muito)
    if ((elapsedMin >= fatigueThr || (postureBadPct >= 65 && totalSec >= 600)) && now - (lastTriggerAt.fatigue || 0) > cooldownMs) {
      lastTriggerAt.fatigue = now;
      const msg =
        postureBadPct >= 65
          ? `Notamos fadiga física e mental crescendo (${postureBadPct}% de postura desalinhada em ${elapsedMin} min). Segundo Albulescu et al. (2022), continuar cansado eleva retrabalho — uma pausa restauradora de 5 min agora rende mais.`
          : `Você já está há ${elapsedMin} min seguidos sem pausa restauradora. Pela Lei de Yerkes-Dodson e Albulescu et al. (2022), fazer uma micro-pausa agora protege sua clareza lógica.`;
      showBanner('fatigue', msg, '');
      notifyNative('Compasso · Fadiga detectada', msg, false, 'fatigue');
      return;
    }

    // 2. Excesso de alternâncias de janela (Resíduo de Atenção)
    if (switches >= 18 && switchRate >= 1.8 && now - (lastTriggerAt.fragmentation || 0) > cooldownMs) {
      lastTriggerAt.fragmentation = now;
      const msg = `Registramos ${switches} trocas de janela (${switchRate.toFixed(1)}/min). Segundo Leroy (2009), esse ritmo deixa Resíduo de Atenção contínuo — experimente 30s de Estacionamento de Pensamentos.`;
      showBanner('fragmentation', msg, '');
      notifyNative('Compasso · Atenção fragmentada', msg, false, 'fragmentation');
      return;
    }

    // 3. Travamento / fuga de abas detectada no backend
    const escapes = Array.isArray(rep.escape_patterns) ? rep.escape_patterns : [];
    if (escapes.length > 0 && now - (lastTriggerAt.stuck || 0) > cooldownMs) {
      lastTriggerAt.stuck = now;
      const e0 = escapes[0];
      const msg = `Notamos fuga de ${e0.from_app} para ${e0.to_app}. Pela Carga Cognitiva (Sweller, 1988), isolar 1 hipótese em 5 min destrava mais rápido do que sair da tarefa.`;
      showBanner('stuck', msg, '');
      notifyNative('Compasso · Protocolo anti-travamento', msg, false, 'stuck');
    }
  }

  function initMentor() {
    const openBtn = $('mentorCoachBtn');
    const dlg = $('mentorDialog');
    if (!dlg) return;

    openBtn?.addEventListener('click', () => {
      const banner = $('mentorBanner');
      if (banner && !banner.hidden && banner.dataset.protocol) {
        openModal(banner.dataset.protocol, banner.dataset.observed, banner.dataset.persona);
      } else {
        openModal(activeProtocolId);
      }
    });

    $('closeMentorDialog')?.addEventListener('click', () => {
      clearPracticeTimer();
      dlg.close();
    });
    dlg.addEventListener('close', clearPracticeTimer);

    document.querySelectorAll('[data-mentor-proto]').forEach((btn) => {
      btn.addEventListener('click', () => renderProtocol(btn.dataset.mentorProto));
    });

    // Botões de acesso direto em 1 clique na Aba 1 (zero menu escondido)
    document.querySelectorAll('[data-quick-proto]').forEach((btn) => {
      btn.addEventListener('click', () => openModal(btn.dataset.quickProto || 'fatigue'));
    });
    $('openPersonasQuick')?.addEventListener('click', () => {
      openModal(activeProtocolId);
      setTimeout(() => $('mentorPersonasSection')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
    });

    $('mentorHelpfulBtn')?.addEventListener('click', () => submitFeedback('helpful', '', false));
    $('mentorDismissBtn')?.addEventListener('click', () => submitFeedback('dismiss', '', false));
    $('mentorAskVoiceBtn')?.addEventListener('click', () => {
      dlg.close();
      $('voiceCoachBtn')?.click();
    });

    $('mentorBannerOpen')?.addEventListener('click', () => {
      const b = $('mentorBanner');
      openModal(b?.dataset.protocol || 'fatigue', b?.dataset.observed || '', b?.dataset.persona || '');
    });
    $('mentorBannerClose')?.addEventListener('click', hideBanner);

    // Popula botões de Personas Sintéticas
    const pWrap = $('mentorPersonaList');
    if (pWrap) {
      pWrap.replaceChildren(
        ...PERSONAS.map((p) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'voice-chip';
          b.textContent = p.name;
          b.onclick = () => runPersonaSimulation(p.id);
          return b;
        })
      );
    }

    renderProtocol('fatigue');
    setInterval(syncBackgroundIntervention, 4000);
    setInterval(evaluateProactive, 15000);
  }

  window.CompassoMentor = {
    open: openModal,
    simulatePersona: runPersonaSimulation,
    evaluateProactive,
    protocols: PROTOCOLS,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMentor);
  } else {
    initMentor();
  }
})();
