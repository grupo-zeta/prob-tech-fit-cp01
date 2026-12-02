/* Compasso · Módulo Pedagógico Ultra-Enxuto (Cenários de Estudo,
   Comportamento Positivo/Negativo expansível e Inspetor Mestre-Detalhe Visão × Hábito) */
(function () {
  'use strict';

  const STORAGE_KEY = 'compasso.studyScenario';

  const SCENARIOS = {
    programming: {
      id: 'programming',
      label: 'Estudando Programação',
      short: 'Programação',
      desc: 'IDE, terminal e docs · separa pesquisa técnica de fuga e cruza olhar/postura com código.',
      context: 'Estudando programação em IDE, terminal e documentação técnica.',
      defaultPositives: [
        { title: 'Blocos contínuos no IDE', detail: 'Permanência estável acima de 15–30 min mantendo cadência regular de código.' },
        { title: 'Postura e olhar estáveis', detail: 'Olhar alinhado à tela e consulta técnica objetiva sem escapar para redes.' },
        { title: 'Retomada pós-pausa', detail: 'Fluidez maior ao voltar para o código após micropausas de 1–5 min.' },
      ],
      defaultNegatives: [
        { title: 'Fuga ao travar em bug', detail: 'Pausa >2 min sem digitar seguida de migração para YouTube, redes ou chat.' },
        { title: 'Checagem do celular', detail: 'Cabeça abaixada (>7s) fragmentando o modelo mental do algoritmo.' },
        { title: 'Trocas rápidas de janela', detail: 'Alternância entre IDE, chat e vídeos gerando Resíduo de Atenção.' },
      ],
      triggers: [
        {
          key: 'stuck_escape',
          tabLabel: 'Bug → Aba',
          title: 'Travamento em bug → Fuga para abas',
          vision: 'Olhar fora da tela + testa franzida (FACS).',
          behavior: 'Pausa >2 min no IDE seguida de vídeo ou rede social.',
          avoid: 'Escreva "// próximo teste:" por 5 min isolando 1 hipótese antes de sair do IDE.',
          ref: 'Sweller (1988)',
          actionLabel: 'Aplicar ritmo',
          action: 'applyBlock',
        },
        {
          key: 'phone_glance',
          tabLabel: 'Celular',
          title: 'Checagem reflexa do celular',
          vision: 'Cabeça inclinada (>21°) + olhar inferior por >7s.',
          behavior: 'Mãos fora do teclado fora de pausa, quebrando a lógica.',
          avoid: 'Deixe o celular fora de vista durante o bloco e cheque apenas no intervalo.',
          ref: 'Leroy (2009)',
          actionLabel: 'Anti-celular',
          action: 'enablePhoneGuard',
        },
        {
          key: 'fatigue_posture',
          tabLabel: 'Fadiga',
          title: 'Fadiga visual e postural',
          vision: 'Tronco curvado, menos piscadas ou pálpebras pesadas.',
          behavior: 'Queda de cadência após ultrapassar seu ciclo natural (~34 min).',
          avoid: 'Faça 1 min de respiração 4-4-4 e olhe para longe por 20s (regra 20-20-20).',
          ref: 'Kaplan (1995) · Albulescu (2022)',
          actionLabel: 'Pausa 1 min',
          action: 'breathe1',
        },
        {
          key: 'tab_fragmentation',
          tabLabel: 'Trocas',
          title: 'Multitarefa entre IDE e chat',
          vision: 'Rotações laterais de cabeça e perda de fixação visual.',
          behavior: 'Alternâncias frequentes por minuto entre código, chat e abas.',
          avoid: 'Ative o Modo Janela Única e responda mensagens apenas entre blocos.',
          ref: 'Gollwitzer (1999) · Zimmerman (2000)',
          actionLabel: 'Janela única',
          action: 'enableSingleWindow',
        },
      ],
    },

    reading: {
      id: 'reading',
      label: 'Leitura & Revisão',
      short: 'Leitura',
      desc: 'PDFs, artigos e notas · monitora olhar no texto e previne leitura passiva.',
      context: 'Leitura acadêmica e revisão ativa em PDFs, artigos e anotações.',
      defaultPositives: [
        { title: 'Fixação ocular no texto', detail: 'Olhar e cabeça estáveis sem interrupções por notificações.' },
        { title: 'Leitura com síntese ativa', detail: 'Alternância entre leitura e anotações próprias elevando retenção.' },
        { title: 'Pausas visuais regulares', detail: 'Evita cansaço ocular em leitura prolongada em tela.' },
      ],
      defaultNegatives: [
        { title: 'Leitura passiva prolongada', detail: 'Rolar páginas sem anotar favorece devaneio e baixa retenção.' },
        { title: 'Sonolência ou cansaço ocular', detail: 'Pálpebras pesadas e tronco inclinado reduzem compreensão.' },
        { title: 'Quebras no meio do texto', detail: 'Checar celular em parágrafos densos obriga a reler.' },
      ],
      triggers: [
        {
          key: 'stuck_escape',
          tabLabel: 'Texto denso',
          title: 'Texto denso → Fuga para abas',
          vision: 'Desvio recorrente de olhar + expressão tensa.',
          behavior: 'Parada longa na página seguida de troca para vídeos/redes.',
          avoid: 'A cada 2 páginas, resuma a ideia em 2 linhas com suas palavras.',
          ref: 'Roediger & Karpicke (2006)',
          actionLabel: 'Aplicar ritmo',
          action: 'applyBlock',
        },
        {
          key: 'phone_glance',
          tabLabel: 'Celular',
          title: 'Checagem do celular na leitura',
          vision: 'Olhar inferior (>7s) com cabeça inclinada.',
          behavior: 'Interrupção do raciocínio gerando releituras.',
          avoid: 'Ative Não Perturbe e deixe o telefone fora da mesa.',
          ref: 'Leroy (2009)',
          actionLabel: 'Anti-celular',
          action: 'enablePhoneGuard',
        },
        {
          key: 'fatigue_posture',
          tabLabel: 'Cansaço',
          title: 'Cansaço ocular e sonolência',
          vision: 'Pálpebras pesadas, menos piscadas e tronco inclinado.',
          behavior: 'Queda no ritmo de leitura e anotação em ciclos longos.',
          avoid: 'Faça 1 min de respiração 4-4-4 e mude para perguntas rápidas.',
          ref: 'Dunlosky (2013) · Kaplan (1995)',
          actionLabel: 'Pausa 1 min',
          action: 'breathe1',
        },
        {
          key: 'tab_fragmentation',
          tabLabel: 'Abas',
          title: 'Excesso de abas na revisão',
          vision: 'Alternância rápida de olhar e cabeça.',
          behavior: 'Trocas contínuas entre PDF, buscas e mensagens.',
          avoid: 'Mantenha apenas texto principal e caderno com Janela Única.',
          ref: 'Zimmerman (2000)',
          actionLabel: 'Janela única',
          action: 'enableSingleWindow',
        },
      ],
    },

    exercises: {
      id: 'exercises',
      label: 'Exercícios & Prática',
      short: 'Exercícios',
      desc: 'Listas e simulados · identifica travamentos em questões difíceis e protege o ritmo.',
      context: 'Resolução ativa de listas, exercícios e simulados.',
      defaultPositives: [
        { title: 'Persistência antes da resposta', detail: 'Sustenta tentativa estruturada antes de abrir gabarito.' },
        { title: 'Ritmo constante na lista', detail: 'Mantém cadência equilibrada entre questões.' },
        { title: 'Foco visual no enunciado', detail: 'Boa estabilidade postural e ocular durante a prática.' },
      ],
      defaultNegatives: [
        { title: 'Fuga em questão difícil', detail: 'Travar e abrir redes ou celular nos primeiros minutos.' },
        { title: 'Tensão facial por frustração', detail: 'Tensão prolongada reduz flexibilidade de raciocínio.' },
        { title: 'Erros por fadiga mental', detail: 'Insistir sem pausa aumenta erros de interpretação.' },
      ],
      triggers: [
        {
          key: 'stuck_escape',
          tabLabel: 'Questão',
          title: 'Bloqueio em questão → Fuga',
          vision: 'Testa franzida (FACS) + olhar fora do enunciado.',
          behavior: 'Pausa sem avançar seguida de aba distrativa.',
          avoid: 'Travou 3 min? Anote o que sabe, pule e volte na próxima rodada.',
          ref: 'Sweller (1988)',
          actionLabel: 'Aplicar ritmo',
          action: 'applyBlock',
        },
        {
          key: 'phone_glance',
          tabLabel: 'Celular',
          title: 'Celular entre questões',
          vision: 'Cabeça abaixada (>7s) + olhar abaixo da tela.',
          behavior: 'Checagens rápidas viram desvios longos na lista.',
          avoid: 'Feche uma meta curta (ex.: 4 questões) antes de olhar o telefone.',
          ref: 'Gollwitzer (1999)',
          actionLabel: 'Anti-celular',
          action: 'enablePhoneGuard',
        },
        {
          key: 'fatigue_posture',
          tabLabel: 'Fadiga',
          title: 'Fadiga cognitiva na prática',
          vision: 'Desalinhamento postural + cansaço ocular.',
          behavior: 'Queda de ritmo e erros bobos em blocos longos.',
          avoid: 'Faça 1 min de respiração guiada antes da próxima bateria.',
          ref: 'Kaplan (1995)',
          actionLabel: 'Pausa 1 min',
          action: 'breathe1',
        },
        {
          key: 'tab_fragmentation',
          tabLabel: 'Consultas',
          title: 'Vídeos que viram distração',
          vision: 'Desvios repetidos de cabeça e perda de fixação.',
          behavior: 'Abrir vídeo explicativo e migrar para recomendações.',
          avoid: 'Ative Janela Única e agrupe dúvidas para pesquisar ao final.',
          ref: 'Leroy (2009)',
          actionLabel: 'Janela única',
          action: 'enableSingleWindow',
        },
      ],
    },

    writing: {
      id: 'writing',
      label: 'Escrita Acadêmica / TCC',
      short: 'Escrita / TCC',
      desc: 'Overleaf, Docs e referências · reduz bloqueio e separa escrita profunda de buscas.',
      context: 'Redação acadêmica, artigos e TCC.',
      defaultPositives: [
        { title: 'Escrita contínua sem travar', detail: 'Consolida parágrafos inteiros sem autoedição precoce.' },
        { title: 'Pesquisa separada do texto', detail: 'Alternância organizada entre referências e redação.' },
        { title: 'Ergonomia preservada', detail: 'Postura alinhada sustentando clareza textual.' },
      ],
      defaultNegatives: [
        { title: 'Bloqueio seguido de fuga', detail: 'Pausa longa na página em branco terminando em redes.' },
        { title: 'Buscas paralelas infinitas', detail: 'Excesso de abas quebra a coesão do argumento.' },
        { title: 'Fadiga revisando o mesmo trecho', detail: 'Tensão facial após ciclos extensos sem pausa.' },
      ],
      triggers: [
        {
          key: 'stuck_escape',
          tabLabel: 'Bloqueio',
          title: 'Página em branco → Abas',
          vision: 'Olhar vagando fora do editor + tensão facial.',
          behavior: 'Sem digitar >2 min seguido de redes ou vídeo.',
          avoid: 'Rascunhe em tópicos por 5 min sem corrigir estilo — revise depois.',
          ref: 'Zimmerman (2000) · Sweller (1988)',
          actionLabel: 'Aplicar ritmo',
          action: 'applyBlock',
        },
        {
          key: 'phone_glance',
          tabLabel: 'Celular',
          title: 'Interrupção pelo celular',
          vision: 'Cabeça inclinada (>7s) com mãos fora do teclado.',
          behavior: 'Quebra a linha de raciocínio do parágrafo.',
          avoid: 'Deixe o celular fora de vista até fechar a subseção do bloco.',
          ref: 'Leroy (2009)',
          actionLabel: 'Anti-celular',
          action: 'enablePhoneGuard',
        },
        {
          key: 'fatigue_posture',
          tabLabel: 'Fadiga',
          title: 'Fadiga visual e postural',
          vision: 'Tronco curvado e queda de conforto ocular.',
          behavior: 'Queda na velocidade de escrita após ~34 min.',
          avoid: 'Faça 1 min de respiração 4-4-4 e releia o trecho em voz alta.',
          ref: 'Kaplan (1995) · Albulescu (2022)',
          actionLabel: 'Pausa 1 min',
          action: 'breathe1',
        },
        {
          key: 'tab_fragmentation',
          tabLabel: 'Trocas',
          title: 'Trocas entre editor e chat',
          vision: 'Movimentação frequente de olhar e cabeça.',
          behavior: 'Alternância rápida entre texto, PDFs e mensagens.',
          avoid: 'Use Janela Única no rascunho e pesquise em bloco separado.',
          ref: 'Gollwitzer (1999) · Leroy (2009)',
          actionLabel: 'Janela única',
          action: 'enableSingleWindow',
        },
      ],
    },
  };

  function readSavedScenario() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v && (v === 'auto' || SCENARIOS[v]) ? v : 'programming';
    } catch {
      return 'programming';
    }
  }

  let selectedScenario = readSavedScenario();
  let selectedTriggerKey = null;
  const openDetailKeys = new Set();
  let lastDiag = null;

  function inferScenarioFromApps(report, state) {
    const names = [
      state?.live?.app || '',
      state?.live?.window_title || '',
      ...((report?.apps || []).slice(0, 3).map((a) => a.app || '')),
    ].join(' ').toLowerCase();
    if (/code|visual studio|xcode|pycharm|intellij|webstorm|cursor|terminal|iterm|warp|github|jupyter|colab|\.py|\.js|\.ts|\.c\b|\.java/.test(names)) {
      return 'programming';
    }
    if (/overleaf|winword|microsoft word|pages|google docs|tcc|artigo|relatorio|relatório/.test(names)) {
      return 'writing';
    }
    if (/anki|acrobat|pdf|preview|pré-visualização|notion|obsidian|livro|slides/.test(names)) {
      return 'reading';
    }
    return 'programming';
  }

  function getActiveScenario(report, state) {
    if (selectedScenario === 'auto') {
      const inferred = inferScenarioFromApps(report, state);
      const base = SCENARIOS[inferred] || SCENARIOS.programming;
      return { ...base, resolvedLabel: `${base.short} (Auto)` };
    }
    const base = SCENARIOS[selectedScenario] || SCENARIOS.programming;
    return { ...base, resolvedLabel: base.short };
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtDur(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
    return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  }

  function buildDiagnostics(report, state, autoProfile, vision) {
    const r = report || {};
    const scenario = getActiveScenario(r, state);
    const total = Number(r.total || 0);
    const focused = Number(r.categories?.focus || 0) + Number(r.categories?.study || 0);
    const distraction = Number(r.categories?.distraction || 0);
    const switches = Number(r.window_switches || r.switches || 0);
    const gazeCov = Number(r.gaze_coverage || 0);
    const gazeCenter = Number(r.gaze_directions?.center || 0);
    const poseCov = Number(r.pose_coverage || 0);
    const postureOk = Number(r.posture || 0);
    const mm = r.multimodal_triggers || {};
    const escapes = Array.isArray(r.escape_patterns) ? r.escape_patterns : [];
    const flows = Array.isArray(r.flow_streaks) ? r.flow_streaks : [];
    const tr = autoProfile?.triggers || {};
    const mh = autoProfile?.microHabits || {};
    const moodStats = autoProfile?.moodStats || {};

    const hasRealData = total >= 60 || escapes.length > 0 || flows.length > 0 || (mh.smartphoneAlerts || 0) > 0;
    const positives = [];
    const negatives = [];

    if (hasRealData) {
      const focusPct = total ? Math.round((100 * focused) / total) : 0;
      if (focusPct >= 55) {
        positives.push({
          title: `Boa sustentação de foco (${focusPct}%)`,
          detail: `${fmtDur(focused)} dedicados a estudo e foco em ${scenario.short}.`,
        });
      }
      if (flows.length > 0) {
        positives.push({
          title: `Fluxo em ${flows[0].app} (${fmtDur(flows[0].seconds)})`,
          detail: `Continuidade mantida sem distrações em "${flows[0].title || flows[0].app}".`,
        });
      }
      if (gazeCov >= 15 && gazeCenter / gazeCov >= 0.65) {
        positives.push({
          title: `Olhar estável (${Math.round((100 * gazeCenter) / gazeCov)}%)`,
          detail: 'Boa fixação ocular confirmada pela visão local.',
        });
      }
      if (poseCov >= 15 && postureOk / poseCov >= 0.65) {
        positives.push({
          title: `Postura alinhada (${Math.round((100 * postureOk) / poseCov)}%)`,
          detail: 'Ombros e tronco alinhados favorecem blocos longos.',
        });
      }
      if ((mh.smartphoneAlerts || 0) === 0 && (r.object_events || 0) === 0 && total >= 180) {
        positives.push({
          title: 'Zero desvios p/ celular',
          detail: 'Telefone fora de vista preservou sua continuidade cognitiva.',
        });
      }

      if (escapes.length > 0) {
        negatives.push({
          title: `Fuga: ${escapes[0].from_app} → ${escapes[0].to_app}`,
          detail: `${fmtDur(escapes[0].from_seconds)} de estudo seguido de ${fmtDur(escapes[0].to_seconds)} em desvio.`,
        });
      }
      if ((tr.stuck || 0) >= 1 || (mm.low_input_gaze_away_seconds || 0) >= 20) {
        negatives.push({
          title: 'Travamento + queda de ritmo',
          detail: `Sobrecarga observada (${tr.stuck || 1} episódio(s) sem avanço).`,
        });
      }
      if ((mh.smartphoneAlerts || 0) >= 1 || (r.object_events || 0) >= 1) {
        const count = Math.max(mh.smartphoneAlerts || 0, r.object_events || 0);
        negatives.push({
          title: `Desvio p/ celular (${count}x)`,
          detail: 'Olhar abaixo da tela fora do teclado quebra a memória de trabalho.',
        });
      }
      if (switches >= 8 || (tr.fragmented || 0) >= 1) {
        negatives.push({
          title: `Muitas trocas (${switches})`,
          detail: 'Alternar rapidamente entre janelas deixa resíduo de atenção.',
        });
      }
      if (poseCov >= 15 && postureOk / poseCov < 0.6) {
        negatives.push({
          title: `Postura desalinhada (${Math.round((100 * (poseCov - postureOk)) / poseCov)}%)`,
          detail: 'Sinal visual precoce de fadiga física.',
        });
      }
      if (distraction > 0 && total > 0 && distraction / total >= 0.15) {
        negatives.push({
          title: `${Math.round((100 * distraction) / total)}% em distração`,
          detail: `${fmtDur(distraction)} fora do objetivo — ative o bloqueio de abas.`,
        });
      }
    }

    for (const item of scenario.defaultPositives) {
      if (positives.length >= 3) break;
      positives.push(item);
    }
    for (const item of scenario.defaultNegatives) {
      if (negatives.length >= 3) break;
      negatives.push(item);
    }

    const stuckCount = (tr.stuck || 0) + escapes.length + ((mm.low_input_gaze_away_seconds || 0) >= 20 ? 1 : 0);
    const phoneCount = (mh.smartphoneAlerts || 0) + (r.object_events || 0);
    const fatigueCount =
      (tr.fatigue || 0) +
      ((mh.postureAlerts || 0) >= 1 || (mm.posture_drop_work_seconds || 0) >= 25 ? 1 : 0) +
      ((moodStats.tired || 0) >= 20 || (moodStats.tense || 0) >= 25 ? 1 : 0);
    const fragCount =
      (tr.fragmented || 0) +
      (switches >= 10 ? 1 : 0) +
      ((mm.gaze_away_work_seconds || 0) >= 40 ? 1 : 0);

    const countsByKey = {
      stuck_escape: stuckCount,
      phone_glance: phoneCount,
      fatigue_posture: fatigueCount,
      tab_fragmentation: fragCount,
    };

    const triggers = scenario.triggers.map((t) => {
      const hits = countsByKey[t.key] || 0;
      return {
        ...t,
        detected: hits > 0,
        statusText: hits > 0 ? `Detectado · ${hits}x` : 'Monitorando',
      };
    });

    return { scenario, hasRealData, positives, negatives, triggers, flows, escapes };
  }

  function renderAxisChart(report) {
    const box = document.getElementById('axisChartContainer');
    if (!box) return;
    let series = Array.isArray(report?.axis_series) ? report.axis_series : [];
    if (!series.length && Array.isArray(report?.timeline) && report.timeline.length) {
      const scoreMap = { focus: 92, study: 82, neutral: 54, distraction: 18 };
      series = report.timeline.map((b, i) => ({
        ts: b.ts,
        minute: i + 1,
        score: scoreMap[b.category] ?? 55,
        category: b.category,
        app: b.app,
        window: b.window || b.app,
        object_detected: Boolean(b.object_detected),
      }));
    }
    if (!series.length) {
      box.innerHTML = '<div class="empty">Inicie uma sessão para ver a curva de foco (X/Y).</div>';
      return;
    }
    const palette = { focus: '#8fd1b5', study: '#9bb8e8', neutral: '#c4b8a8', distraction: '#eb8b92', mixed: '#d6cdbf' };
    const W = 680, H = 152, padL = 34, padR = 14, padT = 12, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const n = series.length;
    const xAt = (i) => padL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const yAt = (score) => padT + plotH - (Math.max(0, Math.min(100, Number(score || 0))) / 100) * plotH;
    const pts = series.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.score).toFixed(1)}`).join(' ');
    const areaPts = `${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${pts} ${xAt(n - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
    const totalMin = Math.max(1, Math.round((report?.total || 60) / 60));
    const circles = series.map((p, i) => {
      const c = p.object_detected ? '#eb8b92' : (palette[p.category] || '#efd9b8');
      const r = p.object_detected || p.category === 'distraction' ? 4 : 2.6;
      return `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(p.score).toFixed(1)}" r="${r}" fill="${c}"><title>${escHtml(p.ts?.slice(11, 16) || '')} · ${escHtml(p.window || p.app)} · ${p.score}%</title></circle>`;
    }).join('');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de foco no estudo em eixo X e Y">
      <defs><linearGradient id="eduAxisFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#efd9b8" stop-opacity="0.3"/><stop offset="100%" stop-color="#efd9b8" stop-opacity="0.02"/></linearGradient></defs>
      <line x1="${padL}" y1="${yAt(100)}" x2="${W - padR}" y2="${yAt(100)}" stroke="rgba(238,226,208,0.14)" stroke-dasharray="3,3"/>
      <line x1="${padL}" y1="${yAt(50)}" x2="${W - padR}" y2="${yAt(50)}" stroke="rgba(238,226,208,0.14)" stroke-dasharray="3,3"/>
      <line x1="${padL}" y1="${yAt(0)}" x2="${W - padR}" y2="${yAt(0)}" stroke="rgba(238,226,208,0.24)"/>
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="rgba(238,226,208,0.24)"/>
      <text x="${padL - 6}" y="${yAt(100) + 4}" fill="#d6cdbf" font-size="9.5" text-anchor="end">100%</text>
      <text x="${padL - 6}" y="${yAt(50) + 4}" fill="#d6cdbf" font-size="9.5" text-anchor="end">50%</text>
      <text x="${padL - 6}" y="${yAt(0) + 4}" fill="#d6cdbf" font-size="9.5" text-anchor="end">0%</text>
      <text x="${padL}" y="${H - 5}" fill="#d6cdbf" font-size="9.5">0 min</text>
      <text x="${W - padR}" y="${H - 5}" fill="#d6cdbf" font-size="9.5" text-anchor="end">${totalMin} min</text>
      <polygon points="${areaPts}" fill="url(#eduAxisFill)"/>
      <polyline fill="none" stroke="#efd9b8" stroke-width="2" points="${pts}"/>
      ${circles}
    </svg>`;
  }

  function executeTriggerAction(action) {
    const $ = (id) => document.getElementById(id);
    if (action === 'breathe1') {
      if (window.CompassoAlba?.abrirRespiracao) window.CompassoAlba.abrirRespiracao(1);
      else $('breatheToggle')?.click();
    } else if (action === 'applyBlock') {
      $('applyBlock')?.click();
    } else if (action === 'enablePhoneGuard') {
      if ($('smartphoneAlertEnabled')) {
        $('smartphoneAlertEnabled').checked = true;
        $('smartphoneAlertEnabled').dispatchEvent(new Event('change'));
      }
      if ($('notice')) {
        $('notice').textContent = 'Alerta anti-celular ativo.';
        $('notice').hidden = false;
      }
    } else if (action === 'enableSingleWindow') {
      if ($('singleWindowEnabled')) {
        $('singleWindowEnabled').checked = true;
        $('singleWindowEnabled').dispatchEvent(new Event('change'));
      }
      if ($('notice')) {
        $('notice').textContent = 'Modo Janela Única ativado.';
        $('notice').hidden = false;
      }
    }
  }

  function renderBehaviorList(container, items, kind) {
    if (!container) return;
    container.innerHTML = items.map((item) => {
      const k = `${kind}:${item.title}`;
      const isOpen = openDetailKeys.has(k) ? ' open' : '';
      return `<details class="detail-row detail-row--${kind}" data-detail-key="${escHtml(k)}"${isOpen}>
        <summary><i class="detail-dot" aria-hidden="true"></i><span>${escHtml(item.title)}</span></summary>
        <p>${escHtml(item.detail)}</p>
      </details>`;
    }).join('');
    container.querySelectorAll('details[data-detail-key]').forEach((d) => {
      d.addEventListener('toggle', () => {
        const key = d.dataset.detailKey;
        if (d.open) openDetailKeys.add(key);
        else openDetailKeys.delete(key);
      });
    });
  }

  function renderTriggerInspector(diag) {
    const host = document.getElementById('multimodalTriggersGrid');
    if (!host || !diag?.triggers?.length) return;

    const valid = diag.triggers.some((t) => t.key === selectedTriggerKey);
    if (!valid) {
      const firstDetected = diag.triggers.find((t) => t.detected);
      selectedTriggerKey = (firstDetected || diag.triggers[0]).key;
    }
    const active = diag.triggers.find((t) => t.key === selectedTriggerKey) || diag.triggers[0];

    const tabsHtml = diag.triggers.map((t) => `
      <button type="button" role="tab" aria-selected="${t.key === active.key}" class="trigger-tab ${t.key === active.key ? 'active' : ''} ${t.detected ? 'is-detected' : ''}" data-trigger-tab="${escHtml(t.key)}">
        <i class="trigger-dot" aria-hidden="true"></i>
        <span>${escHtml(t.tabLabel || t.title)}</span>
      </button>
    `).join('');

    host.innerHTML = `
      <div class="trigger-tabs" role="tablist" aria-label="Gatilhos de desvio">${tabsHtml}</div>
      <div class="trigger-detail ${active.detected ? 'is-detected' : ''}" role="tabpanel">
        <dl class="trigger-kv-list">
          <div class="trigger-kv">
            <dt>Visão</dt>
            <dd>${escHtml(active.vision)}</dd>
          </div>
          <div class="trigger-kv trigger-kv--neg">
            <dt>Hábito</dt>
            <dd>${escHtml(active.behavior)}</dd>
          </div>
          <div class="trigger-kv trigger-kv--avoid">
            <dt>Evitar</dt>
            <dd>${escHtml(active.avoid)}</dd>
          </div>
        </dl>
        <div class="trigger-foot">
          <span class="trigger-ref">${escHtml(active.statusText)} · ${escHtml(active.ref)}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="trigger-action-btn" data-mentor-link="${escHtml(active.key)}">✦ Praticar técnica</button>
            <button type="button" class="trigger-action-btn" data-trigger-action="${escHtml(active.action)}">${escHtml(active.actionLabel)}</button>
          </div>
        </div>
      </div>
    `;

    host.querySelectorAll('[data-trigger-tab]').forEach((btn) => {
      btn.onclick = () => {
        selectedTriggerKey = btn.dataset.triggerTab;
        renderTriggerInspector(lastDiag || diag);
      };
    });
    host.querySelectorAll('[data-trigger-action]').forEach((btn) => {
      btn.onclick = () => executeTriggerAction(btn.dataset.triggerAction);
    });
    host.querySelectorAll('[data-mentor-link]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.mentorLink || '';
        const proto = /fadiga|postur/i.test(key) ? 'fatigue' : /troca|multitarefa/i.test(key) ? 'fragmentation' : /bug|celular|fuga/i.test(key) ? 'stuck' : 'recall';
        window.CompassoMentor?.open?.(proto);
      };
    });
  }

  function renderPedagogy(report, state, autoProfile, vision) {
    const diag = buildDiagnostics(report, state, autoProfile, vision);
    lastDiag = diag;
    const $ = (id) => document.getElementById(id);

    // Fase 1: pills de cenário
    document.querySelectorAll('[data-study-scenario]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.studyScenario === selectedScenario);
    });
    if ($('studyScenarioDesc')) {
      $('studyScenarioDesc').textContent =
        selectedScenario === 'auto'
          ? `Auto · ${diag.scenario.desc}`
          : diag.scenario.desc;
    }

    // Fase 2: Curva de Foco + Fluxo vs. Fugas enxutos
    renderAxisChart(report);
    if ($('studyFlowHighlights')) {
      $('studyFlowHighlights').innerHTML = diag.flows.length
        ? diag.flows.slice(0, 2).map((f) => `<div class="edu-line"><b>${escHtml(f.app)}</b><span>${fmtDur(f.seconds)}</span></div>`).join('')
        : `<div class="edu-line muted">Aguardando blocos em ${escHtml(diag.scenario.short)}</div>`;
    }
    if ($('studyEscapeHighlights')) {
      $('studyEscapeHighlights').innerHTML = diag.escapes.length
        ? diag.escapes.slice(0, 2).map((e) => `<div class="edu-line"><b>${escHtml(e.from_app)} → ${escHtml(e.to_app)}</b><span>${fmtDur(e.to_seconds)}</span></div>`).join('')
        : '<div class="edu-line muted">Nenhuma fuga hoje</div>';
    }

    // Fase 3: Ultra-resumida
    if ($('insightsScenarioBadge')) $('insightsScenarioBadge').textContent = diag.scenario.resolvedLabel;
    if ($('behaviorScenarioName')) $('behaviorScenarioName').textContent = diag.scenario.resolvedLabel;
    if ($('behaviorScenarioContext')) $('behaviorScenarioContext').textContent = diag.scenario.context;
    if ($('behaviorDataSource')) {
      $('behaviorDataSource').textContent = diag.hasRealData ? 'Uso real' : 'Calibrando';
    }

    renderBehaviorList($('positiveBehaviorList'), diag.positives, 'pos');
    renderBehaviorList($('negativeBehaviorList'), diag.negatives, 'neg');

    const detectedCount = diag.triggers.filter((t) => t.detected).length;
    if ($('triggerSummaryBadge')) {
      $('triggerSummaryBadge').textContent = detectedCount
        ? `${detectedCount} ativo${detectedCount > 1 ? 's' : ''}`
        : 'Monitorando';
    }
    renderTriggerInspector(diag);

    return diag;
  }

  function bindScenarioButtons() {
    document.querySelectorAll('[data-study-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedScenario = btn.dataset.studyScenario || 'programming';
        try { localStorage.setItem(STORAGE_KEY, selectedScenario); } catch {}
        window.CompassoPedagogy?.refresh?.();
      });
    });
  }

  window.CompassoPedagogy = {
    getScenarioId: () => selectedScenario,
    render: renderPedagogy,
    snapshot: (report, state, autoProfile, vision) => buildDiagnostics(report, state, autoProfile, vision),
    refresh: () => {
      if (typeof window.__refreshCompassoPedagogy === 'function') {
        window.__refreshCompassoPedagogy();
      } else {
        renderPedagogy(null, null, null, null);
      }
    },
    pdfLines: (report, state, autoProfile, vision) => {
      const diag = buildDiagnostics(report, state, autoProfile, vision);
      return [
        `Cenario de estudo: ${diag.scenario.label}`,
        diag.scenario.context,
        'Pontos positivos observados:',
        ...diag.positives.map((p) => `+ ${p.title}: ${p.detail}`),
        'Pontos negativos e atritos:',
        ...diag.negatives.map((n) => `- ${n.title}: ${n.detail}`),
        'Gatilhos (Visao Computacional x Comportamento Negativo) e como evitar:',
        ...diag.triggers.map((t) => `[${t.statusText}] ${t.title} | Visao: ${t.vision} | Comportamento: ${t.behavior} | Como evitar: ${t.avoid}`),
      ];
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bindScenarioButtons();
      renderPedagogy(null, null, null, null);
    });
  } else {
    bindScenarioButtons();
    renderPedagogy(null, null, null, null);
  }
})();
