/* Compasso 4.2 PRO · Fase de Testes (Acurácia por Alerta + Pesquisa Pós-1h) */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const scores = { rating: 5, usefulness: 5, intrusiveness: 5 };
  let autoSurveyShownInTab = false;

  function showInlineNotice(msg) {
    const el = $('notice');
    if (!el || !msg) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._pilotTimer);
    el._pilotTimer = setTimeout(() => { el.hidden = true; }, 4500);
  }

  function updateScaleButtons() {
    document.querySelectorAll('[data-pilot-scale]').forEach((group) => {
      const key = group.dataset.pilotScale;
      const cur = Number(scores[key] || 5);
      group.querySelectorAll('button[data-val]').forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.val) === cur);
      });
    });
  }

  function formatDurationMin(sec) {
    const mins = Math.max(0, Math.floor(Number(sec || 0) / 60));
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}min` : `${h}h`;
  }

  function renderPilotCard(pf) {
    if (!pf) return;
    const acc = pf.accuracy || {};
    const total = Number(acc.total || 0);
    const hits = Number(acc.hits || 0);
    const misses = Number(acc.misses || 0);

    if ($('pilotAccuracyVal')) {
      $('pilotAccuracyVal').textContent = total > 0 ? `${acc.accuracy_pct}%` : 'Sem votos';
    }
    if ($('pilotAccuracySub')) {
      $('pilotAccuracySub').textContent = `${hits} acertos · ${misses} erros (${total} avaliações)`;
    }
    if ($('pilotElapsedVal')) {
      $('pilotElapsedVal').textContent = formatDurationMin(pf.elapsed_seconds);
    }
    if ($('pilotRemainingSub')) {
      const rem = Number(pf.remaining_seconds || 0);
      if (pf.survey_completed) {
        $('pilotRemainingSub').textContent = 'Marco de 1h concluído';
      } else if (rem <= 0) {
        $('pilotRemainingSub').textContent = '1 hora atingida — avaliação liberada!';
      } else {
        $('pilotRemainingSub').textContent = `Pop-up automático em ~${Math.max(1, Math.ceil(rem / 60))} min`;
      }
    }
    if ($('pilotSurveyVal')) {
      $('pilotSurveyVal').textContent = pf.survey_completed
        ? `Enviada (${pf.latest_survey?.rating || 5}/5)`
        : pf.survey_due
          ? 'Disponível'
          : 'Pendente';
    }
    if ($('pilotSurveySub')) {
      $('pilotSurveySub').textContent = pf.survey_completed
        ? 'Obrigado! Você pode reavaliar se quiser.'
        : pf.survey_due
          ? 'Clique abaixo para responder agora'
          : 'Abre sozinha ao completar 1h';
    }
    if ($('pilotSurveyStatusBadge')) {
      $('pilotSurveyStatusBadge').textContent = pf.survey_completed
        ? 'Avaliada ✓'
        : pf.survey_due
          ? '1h concluída · Avaliar'
          : `Faltam ${Math.max(1, Math.ceil(Number(pf.remaining_seconds || 0) / 60))} min`;
    }
  }

  function openSurveyDialog(manual = false) {
    const dlg = $('pilotSurveyDialog');
    if (!dlg) return;
    if (!manual) {
      if (autoSurveyShownInTab) return;
      // Não sobrepõe outros diálogos já abertos
      if (document.querySelector('dialog[open]')) return;
      autoSurveyShownInTab = true;
    }
    const msgEl = $('pilotSurveyFeedbackMsg');
    if (msgEl) { msgEl.hidden = true; msgEl.textContent = ''; }
    updateScaleButtons();
    if (!dlg.open) dlg.showModal();
  }

  async function sendAlertVote(accurate, protocol, title, message, source = 'panel_banner') {
    const bridge = window.__compassoBridge;
    if (!bridge?.api) return;
    try {
      const res = await bridge.api('alert_feedback', {
        accurate: Boolean(accurate),
        protocol: protocol || 'general',
        title: title || 'Compasso · Alerta',
        message: message || '',
        source,
      });
      if (res?.pilot_feedback) renderPilotCard(res.pilot_feedback);
      showInlineNotice(
        accurate
          ? '✓ Obrigado! Confirmamos o acerto e salvamos na calibração do piloto.'
          : '✓ Anotado! Marcamos como falso alerta para recalibrar a sensibilidade.'
      );
    } catch (_) {
      showInlineNotice('Não foi possível registrar o feedback agora.');
    }
  }

  function syncFromState() {
    const st = window.__compassoBridge?.getState?.();
    const pf = st?.pilot_feedback;
    if (!pf) return;
    renderPilotCard(pf);
    if (pf.survey_due && !autoSurveyShownInTab && !document.body.classList.contains('widget-mode')) {
      openSurveyDialog(false);
    }
  }

  function initPilotFeedback() {
    // Botões "Acertou / Errou" no banner do Mentor Científico (Fadiga / Trocas / Travamento / Recuperação)
    $('mentorBannerHit')?.addEventListener('click', async () => {
      const b = $('mentorBanner');
      const proto = b?.dataset.protocol || 'fatigue';
      const title = $('mentorBannerTitle')?.textContent || 'Compasso · Alerta do Mentor';
      const msg = $('mentorBannerText')?.textContent || '';
      await sendAlertVote(true, proto, title, msg, 'mentor_banner');
      if (b) b.hidden = true;
    });
    $('mentorBannerMiss')?.addEventListener('click', async () => {
      const b = $('mentorBanner');
      const proto = b?.dataset.protocol || 'fatigue';
      const title = $('mentorBannerTitle')?.textContent || 'Compasso · Alerta do Mentor';
      const msg = $('mentorBannerText')?.textContent || '';
      await sendAlertVote(false, proto, title, msg, 'mentor_banner');
      if (b) b.hidden = true;
    });

    // Botões "Sim / Não" no alerta anti-celular / janela única
    $('smartphoneAlertHit')?.addEventListener('click', async () => {
      const txt = $('smartphoneAlertText')?.textContent || 'Alerta anti-celular';
      await sendAlertVote(true, 'smartphone', 'Compasso · Alerta anti-celular', txt, 'smartphone_banner');
      if ($('smartphoneAlertBanner')) $('smartphoneAlertBanner').hidden = true;
    });
    $('smartphoneAlertMiss')?.addEventListener('click', async () => {
      const txt = $('smartphoneAlertText')?.textContent || 'Alerta anti-celular';
      await sendAlertVote(false, 'smartphone', 'Compasso · Alerta anti-celular', txt, 'smartphone_banner');
      if ($('smartphoneAlertBanner')) $('smartphoneAlertBanner').hidden = true;
    });

    // Escalas 1–5 do modal pós-1h
    document.querySelectorAll('[data-pilot-scale]').forEach((group) => {
      const key = group.dataset.pilotScale;
      group.querySelectorAll('button[data-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
          scores[key] = Number(btn.dataset.val);
          updateScaleButtons();
        });
      });
    });

    const dlg = $('pilotSurveyDialog');
    $('closePilotSurvey')?.addEventListener('click', () => dlg?.close());

    $('pilotSurveySubmit')?.addEventListener('click', async () => {
      const bridge = window.__compassoBridge;
      const msgEl = $('pilotSurveyFeedbackMsg');
      try {
        const res = await bridge?.api?.('pilot_survey', {
          action: 'submit',
          rating: scores.rating,
          usefulness: scores.usefulness,
          intrusiveness: scores.intrusiveness,
          accuracy_perception: scores.usefulness,
          comment: ($('pilotSurveyComment')?.value || '').trim(),
        });
        if (res?.pilot_feedback) renderPilotCard(res.pilot_feedback);
        if (msgEl) {
          msgEl.textContent = '✓ Obrigado! Sua avaliação pós-1h foi salva com sucesso.';
          msgEl.hidden = false;
        }
        setTimeout(() => dlg?.close(), 1200);
      } catch (err) {
        if (msgEl) {
          msgEl.textContent = err?.message || 'Não foi possível salvar a avaliação.';
          msgEl.hidden = false;
        }
      }
    });

    $('pilotSurveySnooze')?.addEventListener('click', async () => {
      try {
        const res = await window.__compassoBridge?.api?.('pilot_survey', { action: 'snooze', minutes: 30 });
        if (res?.pilot_feedback) renderPilotCard(res.pilot_feedback);
      } catch (_) {}
      autoSurveyShownInTab = false;
      dlg?.close();
      showInlineNotice('Tudo certo! Vamos lembrar da avaliação em 30 minutos.');
    });

    $('pilotSurveyDismiss')?.addEventListener('click', async () => {
      try {
        const res = await window.__compassoBridge?.api?.('pilot_survey', { action: 'dismiss' });
        if (res?.pilot_feedback) renderPilotCard(res.pilot_feedback);
      } catch (_) {}
      dlg?.close();
    });

    // Botões do cartão "Fase de Testes" na Aba 3
    $('openPilotSurveyBtn')?.addEventListener('click', () => openSurveyDialog(true));

    $('testPilotAlertBtn')?.addEventListener('click', async () => {
      const msg = 'Exemplo de alerta da fase de testes: detectamos fadiga sustentada neste bloco. Clique em "Acertou" ou "Errou" para validar.';
      if (window.CompassoMentor?.simulatePersona) {
        window.CompassoMentor.simulatePersona('luis_fatigue');
        $('mentorDialog')?.close();
      } else {
        await window.__compassoBridge?.api?.('mentor_notify', {
          title: 'Compasso · Fadiga elevada detectada',
          message: msg,
          protocol: 'fatigue',
          force: true,
        });
      }
      showInlineNotice('Alerta de teste disparado! Avalie com "✓ Acertou" ou "✕ Errou" no topo ou na área de trabalho.');
    });

    $('exportPilotBtn')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = '/api/pilot_export';
      a.download = 'compasso-piloto-feedback.json';
      document.body.append(a);
      a.click();
      a.remove();
      showInlineNotice('Arquivo compasso-piloto-feedback.json exportado!');
    });

    updateScaleButtons();
    syncFromState();
    setInterval(syncFromState, 3500);
  }

  window.CompassoPilot = {
    openSurvey: () => openSurveyDialog(true),
    sendAlertVote,
    syncFromState,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPilotFeedback);
  } else {
    initPilotFeedback();
  }
})();
