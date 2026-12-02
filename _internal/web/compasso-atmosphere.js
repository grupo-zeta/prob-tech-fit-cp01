/* Compasso · Atmosfera Alba (parallax do céu, 3 cenas de luz e sessão de respiração guiada) */
(function () {
  'use strict';

  const reduzidoSO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const guarda = {
    ler(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    gravar(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {
        /* armazenamento indisponível */
      }
    },
  };

  const CENAS = ['Névoa verde', 'Azul lunar', 'Cobre ao amanhecer'];
  const THEME_COLORS = ['#1b2a29', '#16253c', '#3a2720'];

  let movimento = guarda.ler('compasso.mov', !reduzidoSO);
  let cena = Number(guarda.ler('compasso.cena', 0));
  if (!Number.isInteger(cena) || cena < 0 || cena >= CENAS.length) cena = 0;

  function aplicaCena() {
    document.body.dataset.scene = String(cena);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[cena] || THEME_COLORS[0]);
    document.querySelectorAll('[data-cena-nome], #cenaNome').forEach((el) => {
      el.textContent = CENAS[cena];
    });
    window.dispatchEvent(new CustomEvent('compasso:scene', { detail: { cena, nome: CENAS[cena] } }));
  }

  function aplicaMovimento() {
    document.documentElement.dataset.mov = movimento ? 'on' : 'off';
    document.querySelectorAll('#mov, [data-mov-toggle]').forEach((el) => {
      if (el.type === 'checkbox') el.checked = movimento;
    });
    window.dispatchEvent(new CustomEvent('compasso:motion', { detail: { movimento } }));
  }

  function initAtmosphere() {
    aplicaCena();
    aplicaMovimento();

    // Sincronizar entre abas/janelas (app <-> site)
    window.addEventListener('storage', (e) => {
      if (e.key === 'compasso.cena') {
        const next = Number(guarda.ler('compasso.cena', 0));
        if (Number.isInteger(next) && next >= 0 && next < CENAS.length) {
          cena = next;
          aplicaCena();
        }
      } else if (e.key === 'compasso.mov') {
        movimento = !!guarda.ler('compasso.mov', !reduzidoSO);
        aplicaMovimento();
      }
    });

    document.querySelectorAll('#cena, [data-cena-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cena = (cena + 1) % CENAS.length;
        guarda.gravar('compasso.cena', cena);
        aplicaCena();
      });
    });

    document.querySelectorAll('#mov, [data-mov-toggle]').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        movimento = !!e.target.checked;
        guarda.gravar('compasso.mov', movimento);
        aplicaMovimento();
      });
    });

    // Parallax do céu e névoa
    const el = document.getElementById('atm');
    if (el) {
      const s = { x: 0, y: 0, scroll: 0, t: 0 };
      const o = { x: 0, y: 0, scroll: 0 };

      window.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType === 'touch') return;
          o.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
          o.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        },
        { passive: true }
      );

      document.documentElement.addEventListener('pointerleave', () => {
        o.x = 0;
        o.y = 0;
      });

      const rola = () => {
        o.scroll = Math.min(window.scrollY || 0, 1400) / 1400;
      };
      window.addEventListener('scroll', rola, { passive: true });
      rola();

      let ant = null;
      let lastPaint = 0;
      let settledOff = false;
      (function frame(t) {
        requestAnimationFrame(frame);
        if (document.hidden || document.body.classList.contains('widget-mode')) {
          ant = null;
          return;
        }
        const on = movimento;
        if (!on) {
          ant = null;
          if (!settledOff) {
            settledOff = true;
            s.x = 0;
            s.y = 0;
            s.scroll = 0;
            el.style.setProperty('--sky-x', '0px');
            el.style.setProperty('--sky-y', '0px');
            el.style.setProperty('--mist-x', '0px');
            el.style.setProperty('--mist-y', '0px');
            el.style.setProperty('--light-x', '56%');
            el.style.setProperty('--light-y', '38%');
          }
          return;
        }
        settledOff = false;
        if (lastPaint && t - lastPaint < 33) return;
        lastPaint = t;
        const dt = ant === null ? 0 : Math.min((t - ant) / 1000, 0.08);
        ant = t;
        s.t += dt;
        const k = -Math.expm1(-dt * 2.4);
        s.x += (o.x - s.x) * k;
        s.y += (o.y - s.y) * k;
        s.scroll += (o.scroll - s.scroll) * k;
        const u = Math.sin(s.t * 0.09) * 8;
        const d = Math.cos(s.t * 0.07) * 5;

        el.style.setProperty('--sky-x', (s.x * -13 + u).toFixed(1) + 'px');
        el.style.setProperty('--sky-y', (s.y * -9 + d - s.scroll * 16).toFixed(1) + 'px');
        el.style.setProperty('--mist-x', (s.x * 18 - u * 1.3).toFixed(1) + 'px');
        el.style.setProperty('--mist-y', (s.y * 12 - d + s.scroll * 14).toFixed(1) + 'px');
        el.style.setProperty('--light-x', (56 + s.x * 12).toFixed(1) + '%');
        el.style.setProperty('--light-y', (38 + s.y * 13).toFixed(1) + '%');
      })(0);
    }

    initBreathingModal();
  }

  function initBreathingModal() {
    const dlg = document.getElementById('dlg');
    const orb = document.getElementById('orb');
    if (!dlg || !orb) return;

    const resp = document.getElementById('resp');
    const respT = document.getElementById('respT');
    const respS = document.getElementById('respS');
    const prog = document.getElementById('prog');
    const iniciar = document.getElementById('iniciar');
    const fimBtn = document.getElementById('fimBtn');
    const dlgH = document.getElementById('dlgH');
    const dlgEb = document.getElementById('dlgEb');

    let dur = 1;
    let seg = 0;
    let rodando = false;
    let ini = 0;
    let tim = 0;
    let feito = false;

    const fmt = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
    const momentos = () => Number(guarda.ler('compasso.albaMin', 0)) || 0;

    function pintaMomentos() {
      const m = momentos();
      const minEl = document.getElementById('minutos');
      const msgEl = document.getElementById('momMsg');
      const btnEl = document.getElementById('momBtn');
      if (minEl) minEl.textContent = String(m);
      if (msgEl) {
        msgEl.textContent = m
          ? 'Obrigado por abrir esse espaço entre os seus blocos. Volte quando quiser.'
          : 'Toda prática de foco começa com uma pequena pausa consciente.';
      }
      if (btnEl) {
        btnEl.textContent = m ? 'Respirar mais um minuto →' : 'Faça seu primeiro minuto →';
      }
    }
    pintaMomentos();

    function pinta() {
      const total = dur * 60;
      const fim = seg >= total;
      const ciclo = seg % 10;
      const fase = ciclo < 4 ? ciclo / 4 : (10 - ciclo) / 6;
      const esc = fim ? 1 : 1 + fase * 0.3;

      orb.style.transform = `scale(${esc.toFixed(3)})`;
      if (resp) {
        resp.classList.toggle('running', rodando);
        resp.classList.toggle('completed', fim);
      }
      if (respT) {
        respT.textContent = fim
          ? 'Muito bem.'
          : rodando
          ? ciclo < 4
            ? 'Inspire'
            : 'Expire'
          : seg > 0
          ? 'Sem pressa.'
          : 'Encontre a sua calma.';
      }
      const resta = Math.ceil(total - seg);
      if (respS) {
        respS.textContent = fim
          ? 'Adicionado aos seus momentos de calma.'
          : `${fmt(resta)} restantes`;
      }
      if (prog) prog.style.width = (seg / total) * 100 + '%';
      if (iniciar) {
        iniciar.textContent = fim
          ? 'Respirar de novo'
          : rodando
          ? 'Pausar'
          : seg > 0
          ? 'Continuar sessão'
          : `Começar · ${dur} ${dur === 1 ? 'minuto' : 'minutos'}`;
      }
      if (fimBtn) fimBtn.textContent = fim ? 'Voltar ao seu espaço' : 'Encerrar sessão';
      if (dlgH) dlgH.hidden = fim;

      if (window.__compasso3d && typeof window.__compasso3d.pulso === 'function') {
        window.__compasso3d.pulso(rodando ? fase : 0);
      }
    }

    function para() {
      clearInterval(tim);
      rodando = false;
    }

    function comeca() {
      const total = dur * 60;
      ini = performance.now() - seg * 1000;
      rodando = true;
      clearInterval(tim);
      tim = setInterval(() => {
        seg = Math.min(total, (performance.now() - ini) / 1000);
        if (seg >= total) {
          para();
          if (!feito) {
            feito = true;
            guarda.gravar('compasso.albaMin', momentos() + dur);
            pintaMomentos();
          }
        }
        pinta();
      }, 100);
      pinta();
    }

    if (iniciar) {
      iniciar.addEventListener('click', () => {
        if (seg >= dur * 60) {
          seg = 0;
          feito = false;
          comeca();
        } else if (rodando) {
          para();
          pinta();
        } else {
          comeca();
        }
      });
    }

    function abre(min) {
      dur = Math.max(1, Number(min) || 1);
      seg = 0;
      feito = false;
      para();
      dlg.hidden = false;
      document.body.classList.add('trava');
      if (dlgEb) {
        dlgEb.textContent = `SUA PAUSA DE ${dur} ${dur === 1 ? 'MINUTO' : 'MINUTOS'}`;
      }
      pinta();
      if (iniciar) iniciar.focus();
    }

    function fecha() {
      para();
      dlg.hidden = true;
      document.body.classList.remove('trava');
      if (window.__compasso3d && typeof window.__compasso3d.pulso === 'function') {
        window.__compasso3d.pulso(0);
      }
    }

    document.querySelectorAll('[data-sessao]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.tagName === 'ARTICLE' && e.target.closest('button')) return;
        abre(+el.dataset.sessao);
      });
    });

    document.querySelectorAll('[data-fechar]').forEach((el) => {
      el.addEventListener('click', fecha);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dlg.hidden) fecha();
    });

    window.CompassoAlba = window.CompassoAlba || {};
    window.CompassoAlba.abrirRespiracao = abre;
    window.CompassoAlba.fecharRespiracao = fecha;
    window.CompassoAlba.isMovimento = () => movimento;
    window.CompassoAlba.getCena = () => cena;
  }

  window.CompassoAlba = {
    isMovimento: () => movimento,
    getCena: () => cena,
    CENAS,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAtmosphere);
  } else {
    initAtmosphere();
  }
})();
