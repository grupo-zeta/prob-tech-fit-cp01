/*
 * Alba — a bússola que acompanha o usuário do Compasso.
 *
 * - Desenho: bússola com carinha. A ponteira aponta para o norte quando a pessoa está no foco
 *   e entorta quando ela se distrai.
 * - Voz única: todos os avisos (motor em segundo plano, Mentor e piloto automático) passam por aqui
 *   e viram uma frase curta e informal. A explicação e o estudo ficam atrás de "Saiba mais".
 * - Tela inicial simples: Alba + cronômetro + um botão + o dia em 3 números. O painel completo
 *   continua a um clique ("Painel completo").
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MODE_KEY = 'compasso.viewMode';

  // ---------------------------------------------------------------------------
  // Estudos citados (abertos em "Saiba mais")
  // ---------------------------------------------------------------------------
  const REFS = {
    breaks: {
      label: 'Albulescu et al. (2022) — micropausas, PLOS ONE',
      url: 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0272460',
    },
    residue: {
      label: 'Leroy (2009) — resíduo de atenção',
      url: 'https://doi.org/10.1016/j.obhdp.2009.04.002',
    },
    load: {
      label: 'Sweller (1988) — carga cognitiva',
      url: 'https://doi.org/10.1207/s15516709cog1202_4',
    },
    retrieval: {
      label: 'Roediger & Karpicke (2006) — lembrar para aprender',
      url: 'https://doi.org/10.1111/j.1467-9280.2006.01693.x',
    },
    techniques: {
      label: 'Dunlosky et al. (2013) — técnicas de estudo que funcionam',
      url: 'https://pubmed.ncbi.nlm.nih.gov/26173288/',
    },
    srl: {
      label: 'Zimmerman (2002) — aprender a se autorregular',
      url: 'https://doi.org/10.1207/s15430421tip4102_2',
    },
    restoration: {
      label: 'Kaplan (1995) — pausas que restauram a atenção',
      url: 'https://doi.org/10.1016/0272-4944(95)90001-2',
    },
  };

  // ---------------------------------------------------------------------------
  // Falas da Alba: curtas, diretas e informais. {min}, {n}, {app}, {user} são trocados na hora.
  // ---------------------------------------------------------------------------
  const LINES = {
    fatigue: {
      mood: 'tired', needle: 0,
      say: ['Ei, já tá há {min} direto. Bora levantar uns 5 minutinhos?', 'Pausa rápida? 5 min agora rendem mais do que insistir cansado.'],
      why: 'Pausas curtas diminuem o cansaço e ajudam você a manter o rendimento até o fim do estudo. Uma revisão de 2022 juntou dezenas de pesquisas sobre isso.',
      ref: 'breaks', practice: 'fatigue', vote: true,
    },
    fragmentation: {
      mood: 'worried', needle: 40,
      say: ['Muita troca de janela por aqui ({n} em 10 min). Escolhe uma coisa só e fecha o resto?', 'Tá pulando de aba em aba. Que tal focar numa coisa por 10 min?'],
      why: 'Cada vez que você troca de tarefa, um pedacinho da atenção fica preso na anterior. Os pesquisadores chamam isso de "resíduo de atenção". Ficar numa coisa só deixa você mais rápido.',
      ref: 'residue', practice: 'fragmentation', vote: true,
    },
    stuck: {
      mood: 'worried', needle: -35,
      say: ['Parece que travou aí. Tenta só um passo pequeno de 5 min. Funciona!', 'Parece que deu uma travada. Divide em um pedaço bem pequeno e vai.'],
      why: 'Quando o problema parece grande demais, a cabeça sobrecarrega e dá vontade de fugir para outra coisa. Quebrar em um passo menor alivia essa carga.',
      ref: 'load', practice: 'stuck', vote: true,
    },
    recall: {
      mood: 'happy', needle: 0,
      say: ['Voltou! Antes de reler tudo, tenta lembrar em 1 min onde parou.', 'Bem-vindo de volta! Lembra de cabeça onde tinha parado?'],
      why: 'Puxar a informação da memória fixa mais o conteúdo do que só reler. É uma das técnicas de estudo com mais evidência.',
      ref: 'retrieval', practice: 'recall', vote: true,
    },
    phone: {
      mood: 'worried', needle: 160,
      say: ['Celular de novo? 👀 Vira ele pra baixo e volta pra tela.', 'Opa, olhando pra baixo faz um tempinho. Bora voltar?'],
      why: 'Dar uma checada rápida no celular parece inofensivo, mas a cabeça leva um tempo para voltar inteira para a tarefa.',
      ref: 'residue', vote: true,
    },
    distraction: {
      mood: 'worried', needle: -40,
      say: ['Deu uma desviada faz {min}. Volta com uma meta pequena de 10 min?', 'Deu uma desviada, né? Tudo bem. Bora retomar devagarinho.'],
      why: 'Escolher uma meta pequena e clara ajuda a voltar para a tarefa sem depender só de força de vontade.',
      ref: 'srl', practice: 'stuck', vote: true,
    },
    praise: {
      mood: 'cheer', needle: 0,
      say: ['Mandou bem! {min} de foco seguidos. 🔥', 'Que sequência! {min} no foco. Segue assim.'],
      why: 'Perceber o que deu certo ajuda você a repetir. Notar os próprios bons momentos faz parte de aprender a se organizar.',
      ref: 'srl', vote: false,
    },
    boot: {
      mood: 'happy', needle: 0,
      say: ['{greet}, {user}! Tô de olho no seu ritmo. É só usar o PC normal.', '{greet}, {user}! Hoje a gente vai no seu ritmo.'],
      why: 'A Alba aprende com o seu uso do dia a dia: quanto tempo você fica focado, quando se distrai e quando precisa de pausa. Tudo fica no seu computador.',
      vote: false,
    },
    hobby: {
      mood: 'happy', needle: 0,
      say: ['Bom descanso! Silenciei os avisos enquanto você curte.', 'Hora do lazer, beleza. Fico quietinha aqui.'],
      why: 'Pausas de verdade, fazendo algo que você gosta, recarregam a atenção para o próximo bloco.',
      ref: 'restoration', vote: false,
    },
    hobby_ergo: {
      mood: 'tired', needle: 0,
      say: ['Faz um tempão na tela. Olha pra longe uns 20 segundos?', 'Descansa a vista rapidinho: 20 segundos olhando longe.'],
      why: 'Depois de muito tempo olhando para a tela, a gente pisca menos e os olhos cansam. Olhar para longe por alguns segundos ajuda.',
      vote: false,
    },
    mood_sad: {
      mood: 'tired', needle: 0,
      say: ['Parece meio pesado agora. Uma água, uma música e um passo pequeno?'],
      why: 'Quando o dia está difícil, diminuir o ritmo e começar por algo pequeno costuma ajudar mais do que se cobrar.',
      vote: true,
    },
    mood_tense: {
      mood: 'worried', needle: 0,
      say: ['Solta os ombros e respira fundo 3 vezes. Ajuda a destravar.'],
      why: 'Tensão no rosto e nos ombros costuma vir junto com frustração. Respirar devagar por alguns segundos ajuda a voltar com a cabeça mais leve.',
      vote: true,
    },
    wrap: {
      mood: 'happy', needle: 0,
      say: ['Fechando o dia: {focus} de foco. Amanhã tem mais!'],
      why: 'Olhar rapidinho para o próprio dia ajuda a planejar melhor o próximo.',
      ref: 'srl', vote: false,
    },
  };
  // Tipos do piloto automático que usam a mesma fala de um protocolo
  const ALIAS = { fragmented: 'fragmentation', return: 'recall', pre_fatigue: 'fatigue', mood_tired: 'fatigue', comm: 'fragmentation', support: 'distraction', object_alert: 'phone' };

  // ---------------------------------------------------------------------------
  // Desenho
  // ---------------------------------------------------------------------------
  function svg(id) {
    return `
<svg class="alba-svg" viewBox="0 0 120 124" role="img" aria-label="Alba, a bússola do Compasso">
  <defs>
    <linearGradient id="${id}-case" x1="20" y1="14" x2="100" y2="112" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ffd09a"/><stop offset=".5" stop-color="#ff9b57"/><stop offset="1" stop-color="#e45f31"/>
    </linearGradient>
    <radialGradient id="${id}-face" cx="50%" cy="38%" r="65%">
      <stop stop-color="#fffaf2"/><stop offset="1" stop-color="#f6e6d0"/>
    </radialGradient>
  </defs>
  <ellipse class="alba-shadow" cx="60" cy="117" rx="30" ry="4.5" fill="#000" opacity=".25"/>
  <g class="alba-body">
    <circle cx="60" cy="62" r="46" fill="url(#${id}-case)"/>
    <circle cx="60" cy="18" r="6" fill="url(#${id}-case)"/>
    <circle cx="60" cy="18" r="2.4" fill="#fff3e3" opacity=".85"/>
    <circle cx="60" cy="62" r="38" fill="url(#${id}-face)"/>
    <g class="alba-ticks" stroke="#e2c196" stroke-width="2" stroke-linecap="round">
      <line x1="60" y1="27" x2="60" y2="31" stroke="#e45f31" stroke-width="2.6"/>
      <line x1="95" y1="62" x2="91" y2="62"/><line x1="25" y1="62" x2="29" y2="62"/><line x1="60" y1="97" x2="60" y2="93"/>
    </g>
    <g class="alba-needle">
      <path d="M60 31 L65.5 57 L60 61 L54.5 57 Z" fill="#e45f31"/>
      <path d="M60 31 L60 61 L54.5 57 Z" fill="#ff9b57"/>
    </g>
    <circle cx="60" cy="61" r="3.6" fill="#c84f27"/>
    <g class="alba-face">
      <g class="alba-eyes">
        <g class="alba-eye"><ellipse cx="47" cy="70" rx="4" ry="5" fill="#1a2625"/><circle cx="48.4" cy="68.2" r="1.4" fill="#fff"/></g>
        <g class="alba-eye"><ellipse cx="73" cy="70" rx="4" ry="5" fill="#1a2625"/><circle cx="74.4" cy="68.2" r="1.4" fill="#fff"/></g>
      </g>
      <g class="alba-eyes-closed" stroke="#1a2625" stroke-width="2.4" stroke-linecap="round" fill="none">
        <path d="M43 71 Q47 74 51 71"/><path d="M69 71 Q73 74 77 71"/>
      </g>
      <ellipse cx="40" cy="79" rx="4.5" ry="2.6" fill="#ff9b8a" opacity=".55"/>
      <ellipse cx="80" cy="79" rx="4.5" ry="2.6" fill="#ff9b8a" opacity=".55"/>
      <g fill="none" stroke="#1a2625" stroke-width="2.4" stroke-linecap="round">
        <path class="alba-mouth alba-mouth--happy" d="M53 80 Q60 86 67 80"/>
        <path class="alba-mouth alba-mouth--neutral" d="M55 82 L65 82"/>
        <path class="alba-mouth alba-mouth--worried" d="M54 84 Q60 79 66 84"/>
        <path class="alba-mouth alba-mouth--tired" d="M55 83 Q60 81 65 83"/>
        <path class="alba-mouth alba-mouth--cheer" d="M52 79 Q60 90 68 79 Z" fill="#1a2625"/>
      </g>
    </g>
  </g>
</svg>`;
  }

  function mount(host, size) {
    if (!host) return null;
    const wrap = document.createElement('div');
    wrap.className = 'alba';
    wrap.dataset.mood = 'happy';
    wrap.style.setProperty('--alba-size', size + 'px');
    wrap.innerHTML = svg('alba' + Math.random().toString(36).slice(2, 7));
    host.replaceChildren(wrap);
    return wrap;
  }

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // Nome do processo → nome que as pessoas reconhecem
  const FRIENDLY = {
    winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', onenote: 'OneNote', outlook: 'Outlook',
    code: 'VS Code', msedge: 'Edge', chrome: 'Chrome', 'google chrome': 'Chrome', firefox: 'Firefox', brave: 'Brave',
    'brave browser': 'Brave', explorer: 'Explorador de Arquivos', acrord32: 'Leitor de PDF', acrobat: 'Acrobat',
    teams: 'Teams', 'ms-teams': 'Teams', discord: 'Discord', spotify: 'Spotify', whatsapp: 'WhatsApp', telegram: 'Telegram',
    devenv: 'Visual Studio', idea64: 'IntelliJ', pycharm64: 'PyCharm', notepad: 'Bloco de Notas', 'notepad++': 'Notepad++',
    windowsterminal: 'Terminal', cmd: 'Prompt de Comando', powershell: 'PowerShell', zoom: 'Zoom', obsidian: 'Obsidian', notion: 'Notion',
  };
  function friendly(app) {
    const raw = String(app || '').trim();
    return FRIENDLY[raw.toLowerCase().replace(/\.exe$/, '')] || raw;
  }
  const DEFAULT_VARS = { min: 'um tempão', n: 'várias trocas', app: 'sua tarefa', focus: 'um bom tempo', user: 'você', greet: 'Oi' };
  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== '' ? vars[k] : (DEFAULT_VARS[k] || '')));
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h) return `${h}h${m ? String(m).padStart(2, '0') : ''}`;
    return `${m} min`;
  }
  function clock(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(s).padStart(2, '0');
  }
  function greet() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }
  function userName(st) {
    try {
      const saved = JSON.parse(localStorage.getItem('compasso.authUser') || 'null');
      const n = (saved && (saved.name || saved.user)) || st?.system_user || '';
      return String(n).split(/[\s@._-]+/)[0] || 'você';
    } catch (_) {
      return st?.system_user || 'você';
    }
  }
  const bridge = () => window.__compassoBridge;
  const getState = () => bridge()?.getState?.() || null;

  // ---------------------------------------------------------------------------
  // Fala (balão) — fila simples, um recado por vez
  // ---------------------------------------------------------------------------
  let current = null;
  let baseLine = null;

  function setMood(mood, needle) {
    document.querySelectorAll('#albaAvatar .alba, #albaMini .alba').forEach((a) => {
      if (mood) a.dataset.mood = mood;
      if (needle !== undefined && needle !== null) a.style.setProperty('--needle', needle + 'deg');
    });
  }

  function render(msg) {
    const text = $('albaText');
    if (!text) return;
    text.textContent = msg.text;
    $('albaMore').hidden = !(msg.why || msg.ref);
    $('albaVote').hidden = !msg.vote;
    $('albaDismiss').hidden = !msg.dismissable;
    const bubble = $('albaBubble');
    bubble.classList.remove('alba-bubble--pop');
    void bubble.offsetWidth;
    bubble.classList.add('alba-bubble--pop');
    setMood(msg.mood, msg.needle);
  }

  /**
   * Mostra um recado. Alertas (importantes) sempre entram; recados leves (saudação, elogio)
   * não cobrem um alerta recente. O mesmo recado repetido em menos de 1 min é ignorado,
   * porque o motor em segundo plano e o Mentor podem avisar a mesma coisa juntos.
   */
  const lastByKey = {};
  function say(msg, { force = false } = {}) {
    const now = Date.now();
    if (!force) {
      if (msg.key && now - (lastByKey[msg.key] || 0) < 60000) return false;
      if (!msg.important && current && current.important && now - current.at < 90000) return false;
    }
    if (msg.key) lastByKey[msg.key] = now;
    current = Object.assign({ dismissable: true }, msg, { at: now });
    render(current);
    return true;
  }

  function sayKey(key, vars = {}, extra = {}) {
    const k = ALIAS[key] || key;
    const line = LINES[k];
    if (!line) return false;
    const st = getState();
    const allVars = Object.assign({ user: userName(st), greet: greet() }, vars);
    return say(Object.assign({
      key: k,
      text: fill(pick(line.say), allVars),
      why: line.why,
      ref: line.ref ? REFS[line.ref] : null,
      practice: line.practice || null,
      mood: line.mood,
      needle: line.needle,
      vote: line.vote,
      important: Boolean(line.vote),
    }, extra));
  }

  function back() {
    current = null;
    if (baseLine) render(baseLine);
  }

  // Números citados no texto antigo (ex.: "45 min", "18 trocas") viram variáveis da fala nova
  function varsFromText(text) {
    const t = String(text || '');
    const min = (t.match(/(\d+)\s*min/) || [])[1];
    const n = (t.match(/(\d+)\s*troca/) || [])[1];
    const app = (t.match(/saída de (.+?) para/) || [])[1];
    return { min: min ? `${min} min` : '', n: n ? `${n} trocas` : '', app: app || '' };
  }

  // ---------------------------------------------------------------------------
  // "Saiba mais"
  // ---------------------------------------------------------------------------
  function openMore() {
    const msg = current || baseLine;
    if (!msg) return;
    $('albaMoreText').textContent = msg.why || '';
    const link = $('albaMoreLink');
    if (msg.ref) {
      link.href = msg.ref.url;
      $('albaMoreRef').textContent = msg.ref.label;
      $('albaMoreRefRow').hidden = false;
    } else {
      $('albaMoreRefRow').hidden = true;
    }
    $('albaMorePractice').hidden = !(msg.practice && window.CompassoMentor?.open);
    $('albaMoreDialog').showModal();
  }

  // ---------------------------------------------------------------------------
  // Tela inicial
  // ---------------------------------------------------------------------------
  function todayNumbers(report) {
    const c = report?.categories || {};
    const focus = (c.focus || 0) + (c.study || 0);
    const distraction = c.distraction || 0;
    const best = Math.max(0, ...((report?.flow_streaks || []).map((f) => f.seconds || 0)));
    return { focus, distraction, best, total: report?.total || 0 };
  }

  /** Resumo enxuto do dia: usado na tela inicial, no relatório e no PDF de uma página. */
  function daySummary(report) {
    const nums = todayNumbers(report);
    const apps = Array.isArray(report?.apps) ? report.apps : [];
    const by = (cat) => apps
      .map((a) => ({ app: friendly(a.app), seconds: cat === 'focus' ? (a.categories?.focus || 0) + (a.categories?.study || 0) : (a.categories?.[cat] || 0) }))
      .filter((a) => a.seconds >= 30 && a.app && !/^compasso$|indispon/i.test(a.app))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 3);
    const topFocus = by('focus');
    const topDistraction = by('distraction');
    const bestStreak = (report?.flow_streaks || [])[0] || null;
    let tip;
    if (nums.focus + nums.distraction < 60) tip = 'Usa o PC normalmente e marca o que é foco e o que é distração. Eu aprendo com isso.';
    else if (nums.distraction > nums.focus * 0.5 && topDistraction[0]) tip = `Amanhã, começa pelo que é mais difícil e deixa ${topDistraction[0].app} pra depois.`;
    else if (nums.best < 20 * 60) tip = 'Tenta um bloco de 25 min sem trocar de aba. Depois, 5 min de pausa.';
    else tip = 'Repete o que funcionou hoje: mesmo horário, mesmas condições.';
    return Object.assign({}, nums, {
      day: report?.day || '',
      sentence: daySentence(nums),
      tip,
      topFocus,
      topDistraction,
      bestApp: bestStreak ? (bestStreak.title || bestStreak.app) : '',
      fmt: fmtDur,
    });
  }

  function renderReportSummary() {
    if (!$('repFocus')) return;
    const report = bridge()?.getReport?.() || getState()?.report;
    if (!report) return;
    const sum = daySummary(report);
    $('repFocus').textContent = fmtDur(sum.focus);
    $('repDistraction').textContent = fmtDur(sum.distraction);
    $('repBest').textContent = sum.best ? fmtDur(sum.best) : '—';
    $('repSentence').textContent = sum.sentence;
    $('repTip').textContent = sum.tip;
    const list = (el, items, empty) => {
      el.replaceChildren(...(items.length ? items : [null]).map((it) => {
        const li = document.createElement('li');
        if (!it) { li.className = 'muted'; li.textContent = empty; return li; }
        const name = document.createElement('span'); name.textContent = it.app;
        const dur = document.createElement('b'); dur.textContent = fmtDur(it.seconds);
        li.append(name, dur);
        return li;
      }));
    };
    const face = document.querySelector('.rep-alba__face .alba');
    if (face) {
      const share = sum.focus / Math.max(1, sum.focus + sum.distraction);
      face.dataset.mood = sum.focus + sum.distraction < 60 ? 'neutral' : share >= 0.75 ? 'cheer' : share >= 0.5 ? 'happy' : 'worried';
      face.style.setProperty('--needle', (share >= 0.5 ? 0 : -35) + 'deg');
    }
    list($('repTopFocus'), sum.topFocus, 'Ainda sem registros.');
    list($('repTopDistraction'), sum.topDistraction, 'Nada por aqui. 👏');
    const bar = $('repBar');
    const total = Math.max(1, sum.focus + sum.distraction);
    bar.style.setProperty('--focus-share', Math.round((100 * sum.focus) / total) + '%');
    bar.hidden = sum.focus + sum.distraction < 60;
  }

  function daySentence(nums) {
    if (nums.total < 120) return 'Seu dia ainda tá começando. Os números aparecem aqui conforme você usa o PC.';
    if (nums.focus + nums.distraction < 60) return 'Ainda tô aprendendo o que é foco e o que é distração pra você. Usa o PC normal.';
    const share = nums.focus / Math.max(1, nums.focus + nums.distraction);
    if (share >= 0.75) return 'Dia bom de foco até agora. Continua assim!';
    if (share >= 0.5) return 'Tá equilibrado. Dá pra melhorar diminuindo as trocas de aba.';
    return 'Bastante distração hoje. Tenta um bloco curto de 15 min no que importa.';
  }

  function baseFor(st) {
    const active = !!st?.active;
    const user = userName(st);
    if (!active) return { text: `${greet()}, ${user}! Quando quiser, é só começar.`, mood: 'neutral', needle: 0, dismissable: false };
    if (st.paused) return { text: 'Pausa merecida. Tô te esperando aqui.', mood: 'tired', needle: 0, dismissable: false };
    const cat = st.category;
    if (cat === 'distraction') return { text: `Hmm, ${friendly(st.live?.app) || 'isso aí'} não parece ser o foco… Bora voltar?`, mood: 'worried', needle: -38, dismissable: false };
    if (cat === 'focus' || cat === 'study') return { text: 'No foco. Tô contigo! 🧭', mood: 'happy', needle: 0, dismissable: false };
    return { text: 'Acompanhando seu ritmo. Usa o PC normal que eu aprendo.', mood: 'neutral', needle: 10, dismissable: false };
  }

  let lastReportDay = null;
  function update() {
    const st = getState();
    if (!st || !$('albaHome')) return;
    const active = !!st.active;
    const paused = !!st.paused;

    $('albaClock').textContent = clock(st.elapsed);
    const app = st.live?.app && !/indispon/i.test(st.live.app) ? st.live.app : '';
    $('albaClockLabel').textContent = !active ? 'Nenhuma sessão agora' : paused ? 'Pausado' : (app ? `Agora em ${friendly(app)}` : 'Acompanhando seu ritmo');
    const main = $('albaMain');
    main.textContent = !active ? 'Começar foco' : paused ? 'Continuar' : 'Pausar';
    main.dataset.action = !active ? 'start' : 'pause';
    $('albaFinish').hidden = !active;

    const nums = todayNumbers(st.report);
    $('albaFocus').textContent = fmtDur(nums.focus);
    $('albaDistraction').textContent = fmtDur(nums.distraction);
    $('albaBest').textContent = nums.best ? fmtDur(nums.best) : '—';
    $('albaDay').textContent = daySentence(nums);
    const bar = $('albaBar');
    const sum = Math.max(1, nums.focus + nums.distraction);
    bar.style.setProperty('--focus-share', Math.round((100 * nums.focus) / sum) + '%');
    bar.hidden = nums.focus + nums.distraction < 60;

    baseLine = baseFor(st);
    // Recado importante fica 90s; depois a Alba volta a falar do momento atual
    if (!current || Date.now() - current.at > 90000) {
      current = null;
      render(baseLine);
    } else {
      setMood(current.mood, current.needle);
    }

    // Recado do motor em segundo plano (também quando o Mentor não está carregado)
    const pend = st.pending_intervention;
    if (pend && pend.id && pend.id !== update.lastPending) {
      update.lastPending = pend.id;
      if (!window.compassoSmartPause) {
        sayKey(pend.protocol === 'stuck' && /celular|baixo da tela/i.test(pend.message || '') ? 'phone' : pend.protocol, varsFromText(pend.message), { src: 'mentor' });
      }
    }
    // Recados do acompanhamento (elogio de foco, desvio, celular na câmera)
    const co = st.coaching;
    if (co && co.id && co.id !== update.lastCoaching) {
      update.lastCoaching = co.id;
      const key = co.kind === 'praise' ? 'praise' : co.kind === 'object_alert' ? 'phone' : 'distraction';
      const mins = Math.max(1, Math.round((co.seconds || 0) / 60));
      sayKey(key, { min: `${mins} min` }, { src: 'coaching' });
    }
    if (st.report?.day && st.report.day !== lastReportDay) lastReportDay = st.report.day;
    if (!document.body.classList.contains('simple-mode') && !$('report')?.hidden) renderReportSummary();
  }

  // ---------------------------------------------------------------------------
  // Modo simples x painel completo
  // ---------------------------------------------------------------------------
  function isSimple() {
    try { return (localStorage.getItem(MODE_KEY) || 'simple') === 'simple'; } catch (_) { return true; }
  }
  function setMode(simple) {
    try { localStorage.setItem(MODE_KEY, simple ? 'simple' : 'full'); } catch (_) {}
    document.body.classList.toggle('simple-mode', simple);
    if (!simple) bridge()?.setTab?.('focus');
    window.scrollTo({ top: 0 });
  }

  // ---------------------------------------------------------------------------
  // Ganchos nos motores existentes
  // ---------------------------------------------------------------------------
  function watchBanner(id, handler) {
    const el = $(id);
    if (!el) return;
    new MutationObserver(() => { if (!el.hidden) handler(el); }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  }

  function voteTarget(kind) {
    // Mantém a coleta "Acertou / Errou" da fase de testes
    const src = current?.src;
    if (src === 'phone-banner') return $(kind === 'hit' ? 'smartphoneAlertHit' : 'smartphoneAlertMiss');
    if (src === 'mentor-banner') return $(kind === 'hit' ? 'mentorBannerHit' : 'mentorBannerMiss');
    return null;
  }

  function init() {
    mount($('albaAvatar'), 150);
    mount($('albaMini'), 34);
    document.querySelectorAll('[data-alba-mount]').forEach((el) => mount(el, Number(el.dataset.albaMount) || 44));
    document.body.classList.toggle('simple-mode', isSimple());

    $('albaMain')?.addEventListener('click', () => {
      const action = $('albaMain').dataset.action;
      if (action === 'start') {
        $('start')?.click();
        setTimeout(() => sayKey('boot', {}, { vote: false }), 600);
      } else {
        $('pause')?.click();
      }
    });
    $('albaFinish')?.addEventListener('click', () => $('finish')?.click());
    $('albaMore')?.addEventListener('click', openMore);
    $('albaDismiss')?.addEventListener('click', back);
    $('albaMoreClose')?.addEventListener('click', () => $('albaMoreDialog').close());
    $('albaMorePractice')?.addEventListener('click', () => {
      $('albaMoreDialog').close();
      window.CompassoMentor?.open?.(current?.practice || 'fatigue');
    });
    $('albaVoteYes')?.addEventListener('click', () => { voteTarget('hit')?.click(); say({ text: 'Valeu! Vou lembrar disso. 😉', mood: 'cheer', needle: 0, important: false }, { force: true }); });
    $('albaVoteNo')?.addEventListener('click', () => { voteTarget('miss')?.click(); say({ text: 'Foi mal! Vou ajustar pra errar menos.', mood: 'neutral', needle: 0, important: false }, { force: true }); });
    $('albaReport')?.addEventListener('click', () => { setMode(false); bridge()?.setTab?.('report'); });
    $('openFullPanel')?.addEventListener('click', () => setMode(false));

    // Modo avançado: desligado por padrão, mostra os cartões técnicos e ferramentas extras
    const ADV_KEY = 'compasso.advanced';
    const applyAdvanced = (on) => {
      document.body.classList.toggle('advanced', on);
      if ($('advancedMode')) $('advancedMode').checked = on;
    };
    let advanced = false;
    try { advanced = localStorage.getItem(ADV_KEY) === '1'; } catch (_) {}
    applyAdvanced(advanced);
    $('advancedMode')?.addEventListener('change', (e) => {
      try { localStorage.setItem(ADV_KEY, e.target.checked ? '1' : '0'); } catch (_) {}
      applyAdvanced(e.target.checked);
    });
    const closeMenu = () => { if ($('headerMoreMenu')) $('headerMoreMenu').open = false; };
    $('menuMentor')?.addEventListener('click', () => { closeMenu(); $('mentorCoachBtn')?.click(); });
    $('menuVoice')?.addEventListener('click', () => { closeMenu(); $('voiceCoachBtn')?.click(); });
    $('backToSimple')?.addEventListener('click', () => setMode(true));

    $('pdfFull')?.addEventListener('click', () => bridge()?.exportPdf?.());
    $('pdf')?.addEventListener('click', (e) => {
      // Botão principal do relatório: PDF de uma página. O completo fica em "Ver todos os dados".
      const report = bridge()?.getReport?.();
      if (!report || !window.CompassoPdf?.exportSummary) return;
      e.stopImmediatePropagation();
      window.CompassoPdf.exportSummary({ report, summary: daySummary(report), user: userName(getState()) });
    }, true);

    watchBanner('mentorBanner', (el) => {
      sayKey(el.dataset.protocol || 'fatigue', varsFromText(el.dataset.observed), { src: 'mentor-banner' });
    });
    watchBanner('smartphoneAlertBanner', () => sayKey('phone', {}, { src: 'phone-banner' }));

    update();
    setInterval(update, 1000);
  }

  // ---------------------------------------------------------------------------
  // API pública (usada pelo piloto automático e pelas notificações)
  // ---------------------------------------------------------------------------
  window.Alba = {
    REFS,
    LINES,
    say,
    sayKey,
    /** Recados do piloto automático (app.js → fire). */
    fromAutopilot(type, p, vars) {
      const key = ALIAS[type] || type;
      if (LINES[key]) return sayKey(key, vars || varsFromText(p?.narrative), { src: 'autopilot' });
      if (!p?.narrative) return false;
      // Fala sem catálogo: usa a frase curta do piloto, sem a parte técnica
      return say({
        text: String(p.narrative).split(/(?<=[.!?])\s/)[0].slice(0, 160),
        why: [p.concept, p.lesson].filter(Boolean).join('. '),
        mood: 'happy', needle: 0, vote: false, important: false, src: 'autopilot',
      });
    },
    /** Texto curto para a notificação do sistema. */
    nativeText(protocol, observed) {
      const key = ALIAS[protocol] || protocol;
      const line = LINES[key];
      if (!line) return null;
      const vars = Object.assign({ user: userName(getState()), greet: greet() }, varsFromText(observed));
      return { title: 'Alba · Compasso', text: fill(line.say[0], vars) };
    },
    mount,
    setMode,
    daySummary,
    renderReportSummary,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
