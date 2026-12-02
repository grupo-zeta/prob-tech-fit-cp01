/* Compasso 4.2 PRO · Gerador de Relatório Executivo em PDF (Identidade Alba)
   Layout A4 estruturado com cabeçalho escuro esmeralda, cards de KPI, barras de uso,
   cartões atômicos sem quebra no meio e sanitização WinAnsi/Latin-1 (sem mojibake). */
(function () {
  'use strict';

  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN_X = 14;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182 mm
  const BOTTOM_SAFE = 278;

  const PALETTE = {
    emerald: [22, 38, 36],
    emeraldMid: [34, 56, 52],
    champagne: [232, 199, 155],
    coral: [228, 95, 49],
    coralSoft: [255, 155, 87],
    ivory: [251, 244, 232],
    cardBg: [247, 245, 240],
    cardAlt: [241, 238, 231],
    cardBorder: [220, 214, 202],
    rule: [226, 222, 214],
    ink: [26, 38, 36],
    muted: [92, 106, 102],
    white: [255, 255, 255],
    posBg: [232, 245, 239],
    posBorder: [176, 218, 199],
    posInk: [24, 102, 72],
    negBg: [252, 236, 238],
    negBorder: [236, 186, 191],
    negInk: [164, 50, 59],
    avoidBg: [253, 246, 235],
    avoidBorder: [236, 204, 162],
    avoidInk: [138, 72, 24],
  };

  const CAT_STYLE = {
    focus: { bg: [228, 243, 236], text: [23, 105, 74], bar: [45, 147, 108] },
    study: { bg: [230, 239, 249], text: [36, 85, 138], bar: [74, 128, 192] },
    neutral: { bg: [236, 236, 232], text: [85, 96, 93], bar: [138, 150, 147] },
    distraction: { bg: [251, 233, 235], text: [168, 50, 59], bar: [212, 91, 99] },
    mixed: { bg: [248, 239, 226], text: [138, 90, 30], bar: [200, 138, 59] },
  };

  const STATUS_PT = {
    active: 'Ativa',
    finished: 'Concluída',
    completed: 'Concluída',
    interrupted: 'Interrompida',
    paused: 'Pausada',
    cancelled: 'Cancelada',
  };

  /**
   * Remove caracteres invisíveis (ex.: BiDi LRM \u200e do WhatsApp no macOS) e
   * converte símbolos fora do conjunto WinAnsi/Latin-1 (preservando acentos PT-BR).
   * Evita que o jsPDF mude a linha inteira para UTF-16BE com espaçamento quebrado.
   */
  function clean(value) {
    if (value == null) return '';
    return String(value)
      .normalize('NFC')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, '')
      .replace(/[\u2192\u279C\u27A1]/g, '->')
      .replace(/[\u2190]/g, '<-')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2026/g, '...')
      .replace(/[\u2022\u25CF\u25CB]/g, '\u00B7')
      .replace(/\u00D7/g, 'x')
      .replace(/\u2265/g, '>=')
      .replace(/\u2264/g, '<=')
      .replace(/\u2248/g, '~')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fmtInt(n) {
    const v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function fmtDateBr(isoDay) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDay || ''));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : clean(isoDay || '');
  }

  function truncate(str, maxLen) {
    const s = clean(str);
    return s.length > maxLen ? s.slice(0, Math.max(1, maxLen - 3)).trimEnd() + '...' : s;
  }

  function drawMiniLogo(doc, cx, cy, r) {
    // Fundo circular sutil
    doc.setFillColor(32, 52, 48);
    doc.setDrawColor(...PALETTE.champagne);
    doc.setLineWidth(0.35);
    doc.circle(cx, cy, r + 1.4, 'FD');

    // Órbita dourada sutil (elipse)
    doc.setDrawColor(232, 199, 155);
    doc.setLineWidth(0.3);
    doc.ellipse(cx, cy, r * 0.92, r * 0.45, 'S');

    // Arco "C" estilizado (segmentos de arco)
    doc.setDrawColor(...PALETTE.coralSoft);
    doc.setLineWidth(1.35);
    const steps = 18;
    const startDeg = 42;
    const endDeg = 318;
    const arcR = r * 0.62;
    let prevX = null;
    let prevY = null;
    for (let i = 0; i <= steps; i++) {
      const deg = startDeg + ((endDeg - startDeg) * i) / steps;
      const rad = (deg * Math.PI) / 180;
      const px = cx + Math.cos(rad) * arcR;
      const py = cy + Math.sin(rad) * arcR;
      if (prevX !== null) doc.line(prevX, prevY, px, py);
      prevX = px;
      prevY = py;
    }

    // Esfera luminosa orbital
    doc.setFillColor(255, 214, 165);
    doc.circle(cx + r * 0.66, cy - r * 0.46, 0.95, 'F');
  }

  function drawHeroHeader(doc, meta) {
    // Banner escuro esmeralda
    doc.setFillColor(...PALETTE.emerald);
    doc.rect(0, 0, PAGE_W, 33, 'F');

    // Filete champanhe inferior
    doc.setFillColor(...PALETTE.champagne);
    doc.rect(0, 33, PAGE_W, 1.1, 'F');

    // Mini logo vetorial + marca
    drawMiniLogo(doc, MARGIN_X + 6.5, 16.5, 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.setTextColor(...PALETTE.ivory);
    doc.text('compasso.', MARGIN_X + 16, 15.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.champagne);
    doc.text(clean(meta.subtitle), MARGIN_X + 16, 22);

    doc.setFontSize(7.8);
    doc.setTextColor(180, 196, 190);
    doc.text(
      clean(`DC / UFRPE  ·  Processamento 100% local${meta.user ? '  ·  ' + meta.user : ''}`),
      MARGIN_X + 16,
      27.5
    );

    // Bloco de metadados à direita
    const rightX = PAGE_W - MARGIN_X;
    doc.setFillColor(...PALETTE.emeraldMid);
    doc.setDrawColor(78, 104, 98);
    doc.setLineWidth(0.25);
    doc.roundedRect(rightX - 58, 6.5, 58, 20.5, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PALETTE.ivory);
    doc.text(clean(meta.dateBr), rightX - 4, 13.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.champagne);
    doc.text(clean(`${meta.totalText} registrados`), rightX - 4, 19.2, { align: 'right' });

    doc.setFontSize(7.5);
    doc.setTextColor(184, 212, 199);
    doc.text(clean(meta.scenarioShort || 'Estudo Autorregulado'), rightX - 4, 24.2, { align: 'right' });
  }

  function drawContinuationHeader(doc, meta) {
    doc.setFillColor(...PALETTE.emerald);
    doc.rect(0, 0, PAGE_W, 13, 'F');
    doc.setFillColor(...PALETTE.champagne);
    doc.rect(0, 13, PAGE_W, 0.7, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PALETTE.ivory);
    doc.text('compasso.', MARGIN_X, 8.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PALETTE.champagne);
    doc.text(clean(`·  ${meta.subtitle}`), MARGIN_X + 20, 8.4);

    doc.setTextColor(196, 208, 204);
    doc.text(clean(`${meta.dateBr}  ·  ${meta.totalText}`), PAGE_W - MARGIN_X, 8.4, { align: 'right' });
  }

  function drawAllFooters(doc) {
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(...PALETTE.rule);
      doc.setLineWidth(0.3);
      doc.line(MARGIN_X, 283, PAGE_W - MARGIN_X, 283);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(...PALETTE.muted);
      doc.text(
        clean('Compasso Cognitivo · 100% local e sem gravação de vídeo. Estimativas visuais apoiam autorregulação e não constituem diagnóstico clínico.'),
        MARGIN_X,
        288
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.emerald);
      doc.text(`Página ${p} de ${totalPages}`, PAGE_W - MARGIN_X, 288, { align: 'right' });
    }
  }

  function drawBadge(doc, x, y, text, style) {
    const label = clean(text);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    const tw = doc.getTextWidth(label);
    const bw = Math.max(15, tw + 5);
    const bh = 4.8;
    doc.setFillColor(...style.bg);
    doc.roundedRect(x, y - 3.4, bw, bh, 1.4, 1.4, 'F');
    doc.setTextColor(...style.text);
    doc.text(label, x + bw / 2, y - 0.1, { align: 'center' });
    return bw;
  }

  function exportReport(opts) {
    const r = opts.report;
    if (!r || !window.jspdf?.jsPDF) return;

    const analysisOnly = Boolean(opts.analysisOnly);
    const a = opts.insights || { index: null, reasons: [], plan: [] };
    const labels = opts.labels || { focus: 'Foco', study: 'Leitura', neutral: 'Neutro', distraction: 'Distração', mixed: 'Misto' };
    const gazeLabels = opts.gazeLabels || { center: 'Centro', left: 'Esquerda', right: 'Direita', up: 'Acima', down: 'Abaixo' };
    const duration = opts.duration || ((s) => `${Math.round(s || 0)}s`);
    const pct = opts.pct || ((x, t) => (t ? Math.round((100 * x) / t) : 0));

    const ped = window.CompassoPedagogy?.snapshot?.(r, opts.state, opts.autoProfile, opts.vision) || null;
    let userName = '';
    try {
      const u = JSON.parse(localStorage.getItem('compasso.authUser') || 'null');
      userName = u?.name || u?.email || '';
    } catch (_) {
      userName = '';
    }

    const doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const meta = {
      subtitle: analysisOnly ? 'Análise Pedagógica e Autorregulação' : 'Relatório de Foco e Aprendizagem Autorregulada',
      dateBr: fmtDateBr(r.day),
      totalText: duration(r.total),
      scenarioShort: ped?.scenario?.short || 'Estudo',
      user: userName,
    };

    drawHeroHeader(doc, meta);
    let y = 40;

    function newPage() {
      doc.addPage();
      drawContinuationHeader(doc, meta);
      y = 20;
    }

    function ensureSpace(neededMm) {
      if (y + neededMm > BOTTOM_SAFE) {
        newPage();
      }
    }

    function sectionTitle(title, subtitle, minBodyH = 18) {
      let subLines = [];
      if (subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        subLines = doc.splitTextToSize(clean(subtitle), CONTENT_W);
      }
      const headerNeeded = 9 + (subLines.length ? subLines.length * 3.8 + 2.2 : 0);
      ensureSpace(headerNeeded + minBodyH);
      doc.setFillColor(...PALETTE.coral);
      doc.roundedRect(MARGIN_X, y - 3.6, 1.8, 5.2, 0.6, 0.6, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(...PALETTE.emerald);
      doc.text(clean(title), MARGIN_X + 4, y);

      doc.setDrawColor(...PALETTE.rule);
      doc.setLineWidth(0.3);
      doc.line(MARGIN_X, y + 2.5, PAGE_W - MARGIN_X, y + 2.5);
      y += 6.2;

      if (subLines.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(...PALETTE.muted);
        doc.text(subLines, MARGIN_X, y);
        y += subLines.length * 3.8 + 2.2;
      }
    }

    // ---------- 1. CARDS DE RESUMO (4 KPIs) ----------
    const focusTotal = Number(r.categories?.focus || 0) + Number(r.categories?.study || 0);
    const distTotal = Number(r.categories?.distraction || 0);
    const focusPct = pct(focusTotal, r.total);
    const indexText = a.index == null ? 'Em coleta' : `${a.index} / 100`;
    const dispRate = r.total >= 60 ? `${((r.window_switches || r.switches || 0) / Math.max(1, r.total / 60)).toFixed(1)} trocas/min` : 'Sessão inicial';
    const kpis = [
      {
        label: 'TEMPO REGISTRADO',
        value: duration(r.total),
        sub: `Foco/estudo: ${focusPct}% · Distração: ${pct(distTotal, r.total)}%`,
        accent: PALETTE.emerald,
      },
      {
        label: 'ÍNDICE DE FOCO',
        value: indexText,
        sub: `Dispersão: ${dispRate}`,
        accent: a.index != null && a.index >= 60 ? CAT_STYLE.focus.bar : a.index != null && a.index < 35 ? CAT_STYLE.distraction.bar : PALETTE.coral,
      },
      {
        label: 'ALTERNÂNCIAS',
        value: `${r.window_switches || 0} janelas`,
        sub: `${r.switches || 0} trocas de aplicativo`,
        accent: CAT_STYLE.study.bar,
      },
      {
        label: 'VISÃO LOCAL',
        value: r.face > 0 ? duration(r.face) : 'Desligada',
        sub: r.gaze_coverage > 0 ? `Olhar válido: ${duration(r.gaze_coverage)}` : 'Sem gravação de vídeo',
        accent: PALETTE.coralSoft,
      },
    ];

    const gap = 3.5;
    const cardW = (CONTENT_W - gap * 3) / 4;
    const cardH = 21;
    kpis.forEach((k, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setFillColor(...PALETTE.cardBg);
      doc.setDrawColor(...PALETTE.cardBorder);
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, y, cardW, cardH, 2.2, 2.2, 'FD');

      doc.setFillColor(...k.accent);
      doc.roundedRect(cx, y, cardW, 1.5, 0.8, 0.8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...PALETTE.muted);
      doc.text(clean(k.label), cx + 3, y + 6.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...PALETTE.ink);
      doc.text(clean(k.value), cx + 3, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...PALETTE.muted);
      const subLines = doc.splitTextToSize(clean(k.sub), cardW - 5);
      doc.text(subLines[0] || '', cx + 3, y + 18);
    });
    y += cardH + 8;

    // ---------- 2. APLICATIVOS E CATEGORIAS ----------
    if (!analysisOnly && Array.isArray(r.apps) && r.apps.length) {
      sectionTitle('Aplicativos e Categorias', 'Distribuição do tempo registrado por aplicativo em primeiro plano.');

      // Cabeçalho da tabela
      doc.setFillColor(...PALETTE.cardAlt);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.8, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PALETTE.muted);
      doc.text('APLICATIVO', MARGIN_X + 3, y + 4.5);
      doc.text('CATEGORIA', MARGIN_X + 68, y + 4.5);
      doc.text('PARTICIPAÇÃO', MARGIN_X + 98, y + 4.5);
      doc.text('TEMPO', PAGE_W - MARGIN_X - 3, y + 4.5, { align: 'right' });
      y += 7.8;

      const maxApps = r.apps.slice(0, 12);
      maxApps.forEach((app, idx) => {
        ensureSpace(9);
        const rowH = 7.8;
        if (idx % 2 === 1) {
          doc.setFillColor(...PALETTE.cardBg);
          doc.rect(MARGIN_X, y - 0.5, CONTENT_W, rowH, 'F');
        }
        const style = CAT_STYLE[app.category] || CAT_STYLE.neutral;
        const share = pct(app.seconds, r.total);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...PALETTE.ink);
        doc.text(truncate(app.app || 'Desconhecido', 34), MARGIN_X + 3, y + 4.6);

        drawBadge(doc, MARGIN_X + 68, y + 4.8, labels[app.category] || 'Neutro', style);

        // Barra horizontal de progresso
        const barX = MARGIN_X + 98;
        const barW = 46;
        doc.setFillColor(228, 231, 229);
        doc.roundedRect(barX, y + 2.3, barW, 2.6, 1, 1, 'F');
        if (share > 0) {
          doc.setFillColor(...style.bar);
          doc.roundedRect(barX, y + 2.3, Math.max(1.8, (barW * Math.min(100, share)) / 100), 2.6, 1, 1, 'F');
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(...PALETTE.ink);
        doc.text(clean(`${duration(app.seconds)} (${share}%)`), PAGE_W - MARGIN_X - 3, y + 4.6, { align: 'right' });

        y += rowH;
      });
      y += 5;
    }

    // ---------- 3. PRINCIPAIS JANELAS EM FOCO ----------
    if (!analysisOnly && Array.isArray(r.windows) && r.windows.length) {
      const sortedWin = [...r.windows].sort((x, z) => (z.seconds || 0) - (x.seconds || 0));
      const meaningful = sortedWin.length > 6 ? sortedWin.filter((w) => (w.seconds || 0) >= 5) : sortedWin;
      const topWin = (meaningful.length ? meaningful : sortedWin).slice(0, 10);
      const hiddenCount = Math.max(0, sortedWin.length - topWin.length);

      sectionTitle('Principais Janelas em Foco', 'Contextos de maior permanência (sem códigos internos de processo).');

      doc.setFillColor(...PALETTE.cardAlt);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.8, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...PALETTE.muted);
      doc.text('JANELA / TÍTULO', MARGIN_X + 3, y + 4.5);
      doc.text('APLICATIVO', MARGIN_X + 102, y + 4.5);
      doc.text('CATEGORIA', MARGIN_X + 136, y + 4.5);
      doc.text('TEMPO', PAGE_W - MARGIN_X - 3, y + 4.5, { align: 'right' });
      y += 7.8;

      topWin.forEach((w, idx) => {
        ensureSpace(9);
        const rowH = 7.4;
        if (idx % 2 === 1) {
          doc.setFillColor(...PALETTE.cardBg);
          doc.rect(MARGIN_X, y - 0.4, CONTENT_W, rowH, 'F');
        }
        const style = CAT_STYLE[w.category] || CAT_STYLE.neutral;
        const titleClean = truncate(w.title || 'Sem título', 52);
        const appClean = truncate(w.app || '-', 18);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(...PALETTE.ink);
        doc.text(titleClean, MARGIN_X + 3, y + 4.5);

        doc.setTextColor(...PALETTE.muted);
        doc.text(appClean, MARGIN_X + 102, y + 4.5);

        drawBadge(doc, MARGIN_X + 136, y + 4.6, labels[w.category] || 'Neutro', style);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...PALETTE.ink);
        doc.text(clean(duration(w.seconds)), PAGE_W - MARGIN_X - 3, y + 4.5, { align: 'right' });

        y += rowH;
      });

      if (hiddenCount > 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.6);
        doc.setTextColor(...PALETTE.muted);
        doc.text(clean(`+ ${hiddenCount} outra(s) janela(s) breve(s) omitida(s) para manter o relatório limpo.`), MARGIN_X + 3, y + 3.5);
        y += 6;
      }
      y += 4;
    }

    // ---------- 4. INTERAÇÃO & SINAIS DE VISÃO LOCAL (2 COLUNAS) ----------
    if (!analysisOnly) {
      const colW = (CONTENT_W - 4) / 2;
      const dirsText = Object.entries(r.gaze_directions || {})
        .map(([k, v]) => `${gazeLabels[k] || k}: ${duration(v)}`)
        .join('  ·  ');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.7);
      const dirLines = doc.splitTextToSize(clean(dirsText || 'Sem leituras de íris.'), colW - 8);
      const boxH = Math.max(41, 34 + dirLines.length * 3.6);
      sectionTitle('Interação no Computador & Visão Local', null, boxH + 4);

      // Card Esquerdo: Teclado & Mouse
      doc.setFillColor(...PALETTE.cardBg);
      doc.setDrawColor(...PALETTE.cardBorder);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, colW, boxH, 2.2, 2.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...PALETTE.emerald);
      doc.text('Teclado, Mouse e Ritmo', MARGIN_X + 4, y + 6.2);

      const leftRows = [
        ['Teclas pressionadas', fmtInt(r.keys)],
        ['Cliques', fmtInt(r.clicks)],
        ['Rolagens', fmtInt(r.scroll)],
        ['Movimentos do cursor', fmtInt(r.moves || 0)],
        ['Deslocamento do mouse', `${fmtInt(r.mouse_distance || 0)} px`],
      ];
      let ly = y + 12.2;
      leftRows.forEach(([k, v]) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.muted);
        doc.text(clean(k), MARGIN_X + 4, ly);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...PALETTE.ink);
        doc.text(clean(v), MARGIN_X + colW - 4, ly, { align: 'right' });
        ly += 5.4;
      });

      // Card Direito: Câmera Local
      const rx = MARGIN_X + colW + 4;
      doc.setFillColor(...PALETTE.cardBg);
      doc.setDrawColor(...PALETTE.cardBorder);
      doc.roundedRect(rx, y, colW, boxH, 2.2, 2.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...PALETTE.emerald);
      doc.text('Visão Local (100% na máquina, sem vídeo)', rx + 4, y + 6.2);

      const rightRows = [
        ['Rosto visível / Cabeça ao centro', `${duration(r.face)} / ${duration(r.centered)}`],
        ['Piscadas estimadas', fmtInt(r.blinks || 0)],
        ['Olhar pelas íris (cobertura válida)', duration(r.gaze_coverage || 0)],
        ['Postura (visível / alinhada)', `${duration(r.pose_coverage || 0)} / ${duration(r.posture || 0)}`],
      ];
      let ry = y + 12.2;
      rightRows.forEach(([k, v]) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.muted);
        doc.text(clean(k), rx + 4, ry);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...PALETTE.ink);
        doc.text(clean(v), rx + colW - 4, ry, { align: 'right' });
        ry += 5.2;
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...PALETTE.muted);
      doc.text(dirLines, rx + 4, ry + 1.2);

      y += boxH + 7;
    }

    // ---------- 5. SESSÕES REGISTRADAS ----------
    if (!analysisOnly && Array.isArray(r.sessions) && r.sessions.length) {
      sectionTitle('Sessões do Dia');
      r.sessions.forEach((s) => {
        ensureSpace(10);
        doc.setFillColor(...PALETTE.cardBg);
        doc.setDrawColor(...PALETTE.cardBorder);
        doc.setLineWidth(0.2);
        doc.roundedRect(MARGIN_X, y, CONTENT_W, 8.2, 1.8, 1.8, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.4);
        doc.setTextColor(...PALETTE.ink);
        doc.text(truncate(s.project || 'Uso Contínuo (IA)', 52), MARGIN_X + 3.5, y + 5.2);

        const goalLabel = Number(s.goal) > 0 ? `Meta: ${s.goal} min` : 'Modo contínuo (IA)';
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.muted);
        doc.text(clean(`${duration(s.seconds)}  ·  ${goalLabel}`), MARGIN_X + 108, y + 5.2);

        const statusKey = String(s.status || '').toLowerCase();
        const statusStyle = statusKey === 'active' || statusKey === 'finished' || statusKey === 'completed'
          ? CAT_STYLE.focus
          : CAT_STYLE.neutral;
        drawBadge(doc, PAGE_W - MARGIN_X - 24, y + 5.3, STATUS_PT[statusKey] || s.status || 'Registrada', statusStyle);

        y += 9.8;
      });
      y += 3;
    }

    // ---------- 6. ANÁLISE LOCAL EXPLICÁVEL & PRÓXIMO BLOCO ----------
    const colW2 = (CONTENT_W - 4) / 2;
    const reasonItems = [
      `Índice de foco: ${a.index ?? 'em coleta'} (fórmula: foco + leitura / tempo registrado).`,
      ...(a.reasons || []),
    ].map(clean).filter(Boolean);
    const planItems = (a.plan || []).map(clean).filter(Boolean);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const reasonWrapped = reasonItems.map((t) => doc.splitTextToSize(`·  ${t}`, colW2 - 8));
    const planWrapped = (planItems.length ? planItems : ['Mantenha blocos estáveis e faça pausas curtas ao notar cansaço.'])
      .map((t) => doc.splitTextToSize(`·  ${t}`, colW2 - 9));

    const rHeight = 11 + reasonWrapped.reduce((acc, ls) => acc + ls.length * 3.9 + 1.8, 0);
    const pHeight = 11 + planWrapped.reduce((acc, ls) => acc + ls.length * 3.9 + 1.8, 0);
    const apBoxH = Math.max(rHeight, pHeight, 26);
    sectionTitle('Análise Local Explicável & Próximo Bloco', null, apBoxH + 5);

    // Esquerda: Análise
    doc.setFillColor(...PALETTE.cardBg);
    doc.setDrawColor(...PALETTE.cardBorder);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, colW2, apBoxH, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...PALETTE.emerald);
    doc.text('Diagnóstico Explicável', MARGIN_X + 4, y + 6.2);

    let ay = y + 11.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(...PALETTE.ink);
    reasonWrapped.forEach((lines) => {
      doc.text(lines, MARGIN_X + 4, ay);
      ay += lines.length * 3.9 + 1.8;
    });

    // Direita: Próximo bloco
    const px = MARGIN_X + colW2 + 4;
    doc.setFillColor(...PALETTE.avoidBg);
    doc.setDrawColor(...PALETTE.avoidBorder);
    doc.roundedRect(px, y, colW2, apBoxH, 2.2, 2.2, 'FD');
    doc.setFillColor(...PALETTE.coral);
    doc.roundedRect(px, y, 1.5, apBoxH, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...PALETTE.avoidInk);
    doc.text('Plano para o Próximo Bloco', px + 5, y + 6.2);

    let py = y + 11.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(...PALETTE.ink);
    planWrapped.forEach((lines) => {
      doc.text(lines, px + 5, py);
      py += lines.length * 3.9 + 1.8;
    });

    y += apBoxH + 7;

    // ---------- 7. DIAGNÓSTICO PEDAGÓGICO & GATILHOS MULTIMODAIS ----------
    if (ped) {
      // 2 colunas: Pontos Positivos x Pontos Negativos
      const pnW = (CONTENT_W - 4) / 2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);

      const measureList = (items) => {
        let totalH = 11;
        const blocks = (items || []).map((item) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.1);
          const tLines = doc.splitTextToSize(clean(item.title), pnW - 8);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          const dLines = doc.splitTextToSize(clean(item.detail), pnW - 8);
          const h = tLines.length * 3.7 + dLines.length * 3.4 + 2.8;
          totalH += h;
          return { tLines, dLines, h };
        });
        return { blocks, totalH: Math.max(24, totalH + 2) };
      };

      const posM = measureList(ped.positives);
      const negM = measureList(ped.negatives);
      const pnH = Math.max(posM.totalH, negM.totalH);
      sectionTitle(
        `Diagnóstico Pedagógico · ${ped.scenario.label}`,
        ped.scenario.context,
        pnH + 6
      );

      // Card Positivos
      doc.setFillColor(...PALETTE.posBg);
      doc.setDrawColor(...PALETTE.posBorder);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN_X, y, pnW, pnH, 2.2, 2.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(...PALETTE.posInk);
      doc.text('+  Pontos Positivos Observados', MARGIN_X + 4, y + 6.4);

      let posY = y + 11.6;
      posM.blocks.forEach((b) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(...PALETTE.ink);
        doc.text(b.tLines, MARGIN_X + 4, posY);
        posY += b.tLines.length * 3.7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(...PALETTE.muted);
        doc.text(b.dLines, MARGIN_X + 4, posY);
        posY += b.dLines.length * 3.4 + 2.8;
      });

      // Card Negativos
      const nx = MARGIN_X + pnW + 4;
      doc.setFillColor(...PALETTE.negBg);
      doc.setDrawColor(...PALETTE.negBorder);
      doc.roundedRect(nx, y, pnW, pnH, 2.2, 2.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(...PALETTE.negInk);
      doc.text('!  Pontos de Atenção e Atritos', nx + 4, y + 6.4);

      let negY = y + 11.6;
      negM.blocks.forEach((b) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(...PALETTE.ink);
        doc.text(b.tLines, nx + 4, negY);
        negY += b.tLines.length * 3.7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(...PALETTE.muted);
        doc.text(b.dLines, nx + 4, negY);
        negY += b.dLines.length * 3.4 + 2.8;
      });

      y += pnH + 7;

      // Gatilhos Multimodais (cartões atômicos — nunca quebram no meio!)
      sectionTitle(
        'Gatilhos de Desvio (Visão Computacional x Comportamento)',
        'Cruzamento entre sinais visuais locais, hábitos de estudo e estratégia prática para evitar cada gatilho.',
        34
      );

      (ped.triggers || []).forEach((tr) => {
        const innerW = CONTENT_W - 28;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const visLines = doc.splitTextToSize(clean(tr.vision), innerW);
        const behLines = doc.splitTextToSize(clean(tr.behavior), innerW);
        const avLines = doc.splitTextToSize(clean(tr.avoid), CONTENT_W - 30);

        const visH = visLines.length * 3.8 + 1.4;
        const behH = behLines.length * 3.8 + 1.8;
        const avH = avLines.length * 3.8 + 4.4;
        const tCardH = 9.5 + visH + behH + avH + 3.5;

        ensureSpace(tCardH + 3);

        // Cartão externo do gatilho
        doc.setFillColor(...PALETTE.cardBg);
        doc.setDrawColor(...(tr.detected ? PALETTE.negBorder : PALETTE.cardBorder));
        doc.setLineWidth(tr.detected ? 0.4 : 0.25);
        doc.roundedRect(MARGIN_X, y, CONTENT_W, tCardH, 2.2, 2.2, 'FD');

        // Título + pill de status
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(...PALETTE.emerald);
        doc.text(truncate(tr.title, 72), MARGIN_X + 4, y + 6);

        const stStyle = tr.detected ? CAT_STYLE.distraction : CAT_STYLE.neutral;
        const stLabel = clean(tr.statusText || (tr.detected ? 'Detectado' : 'Monitorando'));
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        const stW = Math.max(18, doc.getTextWidth(stLabel) + 6);
        drawBadge(doc, PAGE_W - MARGIN_X - stW - 3.5, y + 6.1, stLabel, stStyle);

        let ty = y + 11.4;

        // Linha Visão
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...CAT_STYLE.study.text);
        doc.text('VISÃO', MARGIN_X + 4, ty);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.ink);
        doc.text(visLines, MARGIN_X + 24, ty);
        ty += visH;

        // Linha Comportamento
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...PALETTE.negInk);
        doc.text('HÁBITO', MARGIN_X + 4, ty);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.ink);
        doc.text(behLines, MARGIN_X + 24, ty);
        ty += behH;

        // Caixa destacada "COMO EVITAR"
        doc.setFillColor(...PALETTE.avoidBg);
        doc.setDrawColor(...PALETTE.avoidBorder);
        doc.setLineWidth(0.2);
        doc.roundedRect(MARGIN_X + 3.5, ty - 2.6, CONTENT_W - 7, avH, 1.5, 1.5, 'FD');
        doc.setFillColor(...PALETTE.coral);
        doc.roundedRect(MARGIN_X + 3.5, ty - 2.6, 1.4, avH, 0.7, 0.7, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...PALETTE.avoidInk);
        doc.text('EVITAR', MARGIN_X + 7, ty + 1.4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...PALETTE.ink);
        doc.text(avLines, MARGIN_X + 24, ty + 1.4);

        y += tCardH + 3.5;
      });
    }

    // ---------- 8. NARRATIVA, REEDUCAÇÃO CIENTÍFICA & EVOLUÇÃO ----------
    const ms = r.mentor_stats || opts.state?.mentor_stats || null;
    const au = r.autonomy || opts.state?.autonomy || null;
    const evoComp = r.evolution?.comparison || null;
    const refs = Array.isArray(r.reflections) ? r.reflections : [];
    const mLines = [];
    if (r.daily_narrative) mLines.push(`Narrativa do dia: ${r.daily_narrative}`);
    if (au) mLines.push(`Autonomia Cognitiva (Scaffolding Fading): ${au.score || 0}% - ${au.level || 'Guia Ativo'}. ${au.summary || ''}`);
    if (evoComp?.headline) mLines.push(`Evolução longitudinal: ${evoComp.headline}`);
    if (ms && (ms.total > 0 || ms.practices_done > 0)) {
      mLines.push(
        `Micro-práticas científicas concluídas: ${ms.practices_done || 0} · Avaliações registradas: ${(ms.helpful || 0) + (ms.dismissed || 0)}${ms.accuracy_pct != null ? ` (${ms.accuracy_pct}% úteis)` : ''}.`
      );
      (ms.recent_notes || []).slice(0, 3).forEach((n) => mLines.push(`[Prática · ${n.protocol}] ${n.note}`));
    }
    refs.slice(0, 3).forEach((rf) => mLines.push(`[Autorreflexão · ${String(rf.ts || '').slice(11, 16)}] ${rf.text}`));

    const cleanMLines = mLines.map(clean).filter(Boolean);
    if (cleanMLines.length) {
      const estH = 14 + cleanMLines.length * 5.2;
      sectionTitle('Narrativa, Reeducação Científica & Evolução (SRL)', 'Síntese narrativa, autorreflexão de Zimmerman, autonomia cognitiva (Fading) e calibração local.', estH);
      doc.setFillColor(...PALETTE.posBg);
      doc.setDrawColor(...PALETTE.posBorder);
      doc.setLineWidth(0.25);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      const wrappedM = cleanMLines.map((ln) => doc.splitTextToSize(`·  ${ln}`, CONTENT_W - 8));
      const mBoxH = 6 + wrappedM.reduce((acc, ls) => acc + ls.length * 3.9 + 1.6, 0);
      ensureSpace(mBoxH + 4);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, mBoxH, 2.2, 2.2, 'FD');
      let my = y + 5.5;
      doc.setTextColor(...PALETTE.ink);
      wrappedM.forEach((ls) => {
        doc.text(ls, MARGIN_X + 4, my);
        my += ls.length * 3.9 + 1.6;
      });
      y += mBoxH + 6;
    }

    // ---------- 9. REVISÃO VISUAL OPCIONAL COM IA ----------
    const contextual = Array.isArray(opts.contextLines) ? opts.contextLines.map(clean).filter(Boolean) : [];
    if (contextual.length) {
      sectionTitle('Revisão Visual das Capturas com IA');
      contextual.forEach((line) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        const lines = doc.splitTextToSize(`·  ${line}`, CONTENT_W - 6);
        ensureSpace(lines.length * 4 + 3);
        doc.setTextColor(...PALETTE.ink);
        doc.text(lines, MARGIN_X + 3, y);
        y += lines.length * 4 + 1.8;
      });
    }

    drawAllFooters(doc);
    doc.save(`compasso-${analysisOnly ? 'analise' : 'relatorio'}-${r.day || 'hoje'}.pdf`);
  }

  window.CompassoPdf = {
    exportReport,
    clean,
  };
})();
