import http.client
import json
from pathlib import Path
import plistlib
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import app
import context_tools
import platform_runtime as pr


class CrossPlatformTests(unittest.TestCase):
    def test_macos_data_root_and_web_root(self):
        with patch.object(pr.sys, 'platform', 'darwin'):
            data_root = pr.get_data_root(ROOT, frozen=False)
            self.assertEqual(data_root, Path.home() / 'Library' / 'Application Support' / 'Compasso')
            self.assertEqual(pr.get_platform_id(), 'macos')
            self.assertEqual(pr.get_os_label(), 'macOS')
        web_root = pr.resolve_web_root(ROOT, ROOT)
        self.assertTrue((web_root / 'index.html').is_file())
        self.assertTrue((web_root / 'site.html').is_file())
        self.assertTrue((web_root / 'compasso-3d.js').is_file())
        self.assertTrue((web_root / 'fontes' / 'geist-latin-wght-normal.woff2').is_file())

    def test_macos_monitor_cursor_tracking_and_snapshot(self):
        with patch.object(pr.sys, 'platform', 'darwin'), \
             patch.object(pr.MacOSMonitor, '_load_frameworks', lambda self: None):
            mon = pr.MacOSMonitor(start_threads=False)
            mon._frontmost = dict(app='Xcode', pid=4242, title='Compasso.swift', win_id=255, bounds=None)
            mon.record_cursor_position(100, 100)
            mon.record_cursor_position(130, 140)
            mon.record_cursor_position(130, 140)  # duplicate ignored
            snap = mon.snapshot()
            self.assertEqual(snap['app'], 'Xcode')
            self.assertEqual(snap['window_title'], 'Compasso.swift')
            self.assertEqual(snap['window_id'], '4242:ff')
            self.assertEqual(snap['moves'], 1)
            self.assertAlmostEqual(snap['mouse_distance'], 50.0, places=3)
            self.assertEqual(snap['mouse_x'], 130)
            self.assertEqual(snap['mouse_y'], 140)

    def test_macos_launch_agent_plist_lifecycle(self):
        with tempfile.TemporaryDirectory() as td:
            plist_file = Path(td) / 'com.grupozeta.compasso.plist'
            with patch.object(pr.sys, 'platform', 'darwin'), \
                 patch.object(pr, 'macos_launch_agent_path', return_value=plist_file), \
                 patch.object(pr.subprocess, 'run') as mock_run:
                self.assertFalse(pr.startup_enabled())
                pr.set_startup(True, ROOT, frozen=False)
                self.assertTrue(plist_file.is_file())
                self.assertTrue(pr.startup_enabled())
                loaded = plistlib.loads(plist_file.read_bytes())
                self.assertEqual(loaded['Label'], pr.LAUNCH_AGENT_LABEL)
                self.assertTrue(loaded['RunAtLoad'])
                self.assertIn('--startup', loaded['ProgramArguments'])
                pr.set_startup(False, ROOT, frozen=False)
                self.assertFalse(plist_file.exists())
                self.assertFalse(pr.startup_enabled())
                self.assertGreaterEqual(mock_run.call_count, 0)

    def test_macos_app_roles_and_protected_apps(self):
        for mac_app in ('Xcode', 'Terminal', 'iTerm2', 'Pages', 'Keynote', 'Preview', 'Visual Studio Code', 'Grok Build', 'Simulator'):
            self.assertEqual(app.infer_behavioral_role(mac_app, '', 'neutral'), 'work', f'Expected work for {mac_app}')
        self.assertEqual(app.infer_behavioral_role('\u200eWhatsApp', '', 'neutral'), 'distraction')
        self.assertEqual(app.infer_behavioral_role('Compasso', 'Compasso • Painel', 'neutral'), 'neutral')
        norm_self = app.normalize_live_snapshot({'app': 'Google Chrome', 'window_title': 'Compasso • Widget: gravação da câmera'})
        self.assertEqual(norm_self['app'], 'Compasso')
        norm_wa = app.normalize_live_snapshot({'app': '\u200eWhatsApp', 'window_title': '\u200eWhatsApp'})
        self.assertEqual(norm_wa['app'], 'WhatsApp')
        self.assertEqual(norm_wa['window_title'], 'WhatsApp')
        for secret_app in ('keychain access', 'acesso às chaves', 'passwords', 'senhas', '1password', 'bitwarden'):
            self.assertIn(secret_app, context_tools.PROTECTED_APPS)

    def test_macos_capture_dispatch(self):
        fake_png = context_tools.encode_png(2, 2, [b'\x10\x20\x30' * 2] * 2)
        with patch.object(context_tools.sys, 'platform', 'darwin'), \
             patch.object(context_tools, 'capture_foreground_macos', return_value=fake_png) as mock_cap:
            out = context_tools.capture_foreground('4242:ff')
            self.assertEqual(out, fake_png)
            mock_cap.assert_called_once_with('4242:ff')

    def test_macos_command_scripts_use_unix_lf(self):
        for script_name in ('Iniciar-Compasso.command', 'Parar-Compasso.command'):
            path = ROOT / script_name
            raw = path.read_bytes()
            self.assertTrue(raw.startswith(b'#!/bin/bash\n'), f'{script_name} must start with LF bash shebang')
            self.assertNotIn(b'\r', raw, f'{script_name} must use LF line endings only for macOS compatibility')

    def test_native_notification_and_mentor_self_calibration(self):
        with patch.object(pr.sys, 'platform', 'darwin'), \
             patch.object(pr, '_spawn_detached') as mock_spawn:
            ok = pr.send_native_notification('Compasso · Fadiga', 'Pausa de 5 min evita retrabalho.', 'Mentor')
            self.assertTrue(ok)
            mock_spawn.assert_called_once()
            cmd = mock_spawn.call_args[0][0]
            self.assertEqual(cmd[0], 'osascript')
            self.assertIn('Compasso · Fadiga', cmd)

        with tempfile.TemporaryDirectory() as td:
            store = app.Store(Path(td) / 'mentor.sqlite3')
            try:
                store.record_mentor_feedback({'protocol': 'fatigue', 'rating': 'helpful', 'note': 'Bateu certinho'})
                store.record_mentor_feedback({'protocol': 'fatigue', 'rating': 'dismiss'})
                store.record_mentor_feedback({'protocol': 'fatigue', 'rating': 'dismiss'})
                res = store.record_mentor_feedback({'protocol': 'recall', 'rating': 'practice', 'note': 'Lembrei do filtro SQLite', 'practice_completed': True})
                ms = res['mentor_stats']
                self.assertEqual(ms['helpful'], 1)
                self.assertEqual(ms['dismissed'], 2)
                self.assertEqual(ms['practices_done'], 1)
                self.assertEqual(ms['accuracy_pct'], 33)
                self.assertEqual(ms['sensitivity_offset'], 3)  # auto-calibrates gentler (+3 min)
            finally:
                store.db.close()

    def test_contextual_title_smart_pause_fading_and_evolution(self):
        # 1. Classificação contextual por título (Cronus-inspired)
        role_yt_study, _ = app.classify_window_context('Google Chrome', 'YouTube - Aula de Estruturas de Dados em Python', 'neutral')
        role_yt_shorts, _ = app.classify_window_context('Google Chrome', 'YouTube Shorts - Melhores Memes', 'neutral')
        role_reddit_dev, _ = app.classify_window_context('Google Chrome', 'r/programming - Python tips - Reddit', 'neutral')
        self.assertEqual(role_yt_study, 'work')
        self.assertEqual(role_yt_shorts, 'distraction')
        self.assertEqual(role_reddit_dev, 'work')

        # 2. Smart Pause para aulas ao vivo e reuniões (LookAway-inspired)
        sp_meet = app.detect_smart_pause('Google Chrome', 'Meet - Aula de Tecnologias na Educação - Google Meet')
        sp_zoom = app.detect_smart_pause('zoom.us', 'Zoom Meeting')
        sp_code = app.detect_smart_pause('Visual Studio Code', 'app.py')
        self.assertTrue(sp_meet['active'])
        self.assertTrue(sp_zoom['active'])
        self.assertFalse(sp_code['active'])

        # 3. Evolução longitudinal + Scaffolding Fading + Narrativa & Reflexão (FLoRA/MetaTutor/Dayflow-inspired)
        with tempfile.TemporaryDirectory() as td:
            store = app.Store(Path(td) / 'evo.sqlite3')
            try:
                today = app.D.date.today()
                # 4 dias com melhoria progressiva de foco (40% -> 50% -> 80% -> 90%)
                day_plan = [
                    (today - app.D.timedelta(days=3), 40, 60),
                    (today - app.D.timedelta(days=2), 50, 50),
                    (today - app.D.timedelta(days=1), 80, 20),
                    (today, 90, 10),
                ]
                for idx, (day_d, work_s, dist_s) in enumerate(day_plan, start=1):
                    ts_w = f'{day_d.isoformat()}T10:00:00-03:00'
                    ts_d = f'{day_d.isoformat()}T10:10:00-03:00'
                    store.db.execute(
                        'INSERT INTO samples(session_id,ts,seconds,app,idle,keys,clicks,scroll,blinks,window_title,window_key) VALUES(?,?,?,?,0,10,2,0,0,?,?)',
                        (idx, ts_w, work_s, 'Visual Studio Code', 'app.py', f'wk-w-{idx}'),
                    )
                    store.db.execute(
                        'INSERT INTO samples(session_id,ts,seconds,app,idle,keys,clicks,scroll,blinks,window_title,window_key) VALUES(?,?,?,?,0,1,1,0,0,?,?)',
                        (idx, ts_d, dist_s, 'Instagram', 'Reels', f'wk-d-{idx}'),
                    )
                store.db.commit()
                for _ in range(3):
                    store.record_mentor_feedback({'protocol': 'fatigue', 'rating': 'practice', 'note': 'Pausa feita', 'practice_completed': True})
                ref_res = store.record_reflection({'mood': 'flow', 'text': 'Conclui a parte de SQLite sem distracoes'})
                self.assertTrue(ref_res['ok'])
                self.assertEqual(len(ref_res['reflections']), 1)

                rep = store.report(today.isoformat())
                evo = rep['evolution']
                au = rep['autonomy']
                self.assertEqual(evo['comparison']['days_tracked'], 4)
                self.assertGreater(evo['comparison']['focus_delta_pct'], 0)
                self.assertEqual(au['stage'], 'autonomous')
                self.assertEqual(au['fading_bonus_min'], 12)
                self.assertIn('Conclui a parte de SQLite', rep['daily_narrative'])
            finally:
                store.db.close()

    def test_autonomous_boot_and_background_mentor_notifications(self):
        with tempfile.TemporaryDirectory() as td:
            store = app.Store(Path(td) / 'auto.sqlite3')
            try:
                with patch.object(app, 'startup_enabled', return_value=False), \
                     patch.object(app, 'set_startup') as mock_set_startup:
                    sid = store.ensure_autonomous_session(register_startup=True, enable_os_notify=True)
                    self.assertIsNotNone(sid)
                    self.assertEqual(store.active, sid)
                    self.assertFalse(store.paused)
                    mock_set_startup.assert_called_once_with(True)
                    # Segunda chamada não força set_startup novamente se o usuário desligar depois
                    store.ensure_autonomous_session(register_startup=True, enable_os_notify=True)
                    mock_set_startup.assert_called_once()

                with patch.object(app, 'send_native_notification', return_value=True) as mock_notify:
                    # 1. Silencioso em Smart Pause (Google Meet) mesmo com fadiga alta
                    store.bg_mentor['work_streak_sec'] = 45 * 60.0
                    store.bg_mentor['last_eval'] = 0.0
                    store._evaluate_background_mentor(1000.0, 2.0, {'app': 'Google Chrome', 'window_title': 'Google Meet - Aula', 'idle': 0}, 'work')
                    self.assertIsNone(store.bg_mentor['pending'])
                    mock_notify.assert_not_called()

                    # 2. Dispara feedback científico + notificação nativa automaticamente em VS Code
                    store.bg_mentor['work_streak_sec'] = 42 * 60.0
                    store.bg_mentor['last_eval'] = 0.0
                    store._evaluate_background_mentor(1050.0, 2.0, {'app': 'Visual Studio Code', 'window_title': 'app.py', 'idle': 0}, 'work')
                    pend = store.state()['pending_intervention']
                    self.assertIsNotNone(pend)
                    self.assertEqual(pend['protocol'], 'fatigue')
                    self.assertEqual(pend['source'], 'background')
                    mock_notify.assert_called_once()

                    # 3. Acknowledge limpa a pendência
                    store.acknowledge_pending_intervention()
                    self.assertIsNone(store.state()['pending_intervention'])
            finally:
                store.db.close()

    def test_coach_dialogue_local_fallback_and_ollama_inkling(self):
        ctx = {
            'total_seconds': 900,
            'focus_pct': 65,
            'distraction_pct': 15,
            'window_switches': 12,
            'top_app': 'Visual Studio Code',
            'scenario': 'Estudando Programação',
            'active_triggers': [{'title': 'Travamento em bug -> Fuga para abas', 'avoid': 'Escreva um micro-passo de 5 min.'}],
        }
        # Offline fallback: 0 external calls, immediate SRL reply
        with patch.object(context_tools, 'list_ollama_models', return_value=(False, [])):
            res = context_tools.coach_dialogue('Quais são meus gatilhos?', ctx, model='inkling-2-mini', prefer_ollama=True)
            self.assertTrue(res['ok'])
            self.assertEqual(res['engine'], 'local')
            self.assertIn('Travamento em bug', res['reply'])

        # Ollama local with inkling-2-mini available (loopback only)
        with patch.object(context_tools, 'list_ollama_models', return_value=(True, ['inkling-2-mini:latest', 'gemma3:4b'])), \
             patch.object(context_tools, 'chat_ollama_local', return_value='Mantenha um bloco curto de 20 minutos.') as mock_chat:
            res = context_tools.coach_dialogue('Me dê um plano', ctx, model='inkling-2-mini', prefer_ollama=True)
            self.assertTrue(res['ok'])
            self.assertEqual(res['engine'], 'ollama')
            self.assertEqual(res['model'], 'inkling-2-mini:latest')
            self.assertIn('20 minutos', res['reply'])
            mock_chat.assert_called_once()

    def test_open_app_window_silences_chromium_stderr_and_logs(self):
        fake_chrome = Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
        with patch.object(pr, '_chromium_candidates', return_value=[fake_chrome]), \
             patch.object(Path, 'is_file', return_value=True), \
             patch.object(pr.subprocess, 'Popen') as mock_popen:
            launched = pr.open_app_window('http://127.0.0.1:8765/', Path('/tmp/compasso-data'))
            self.assertEqual(launched, 'Google Chrome')
            mock_popen.assert_called_once()
            cmd = mock_popen.call_args[0][0]
            kwargs = mock_popen.call_args[1]
            self.assertIn('--disable-logging', cmd)
            self.assertIn('--log-level=3', cmd)
            self.assertEqual(kwargs.get('stdin'), pr.subprocess.DEVNULL)
            self.assertEqual(kwargs.get('stdout'), pr.subprocess.DEVNULL)
            self.assertEqual(kwargs.get('stderr'), pr.subprocess.DEVNULL)

    def test_http_server_serves_alba_assets_and_platform_state(self):
        app._register_mime_types()
        with tempfile.TemporaryDirectory() as td:
            original_win = app.WindowsMonitor

            class StubMonitor:
                def snapshot(self):
                    return dict(app='Xcode', idle=0, keys=0, clicks=0, scroll=0, moves=0, mouse_distance=0.0,
                                hooks=True, mouse_x=0, mouse_y=0, window_id='1:1', window_title='Projeto')

            app.WindowsMonitor = StubMonitor
            server = app.ThreadingHTTPServer(('127.0.0.1', 0), app.Handler)
            server.store = app.Store(Path(td) / 'http-test.sqlite3')
            port = server.server_address[1]
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with patch.object(app, 'PORT', port):
                    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
                    for path, expected_ctype in (
                        ('/', 'text/html'),
                        ('/site.html', 'text/html'),
                        ('/compasso-3d.js', 'javascript'),
                        ('/report-pdf.js', 'javascript'),
                        ('/voice-coach.js', 'javascript'),
                        ('/science-mentor.js', 'javascript'),
                        ('/fontes/geist-latin-wght-normal.woff2', 'font/woff2'),
                        ('/img/sky.jpg', 'image/jpeg'),
                    ):
                        conn.request('GET', path)
                        resp = conn.getresponse()
                        body = resp.read()
                        self.assertEqual(resp.status, 200, f'{path} returned {resp.status}')
                        self.assertIn(expected_ctype, resp.getheader('Content-Type', ''), f'Bad MIME on {path}')
                        self.assertGreater(len(body), 0)

                    conn.request('GET', '/api/state')
                    resp = conn.getresponse()
                    state = json.loads(resp.read().decode('utf-8'))
                    self.assertEqual(resp.status, 200)
                    self.assertIn(state['platform'], ('windows', 'macos', 'linux'))
                    self.assertIn(state['os_label'], ('Windows', 'macOS', 'Linux'))
                    self.assertTrue(bool(state.get('system_user')))

                    headers = {
                        'Content-Type': 'application/json',
                        'X-Compasso-Token': state['token'],
                    }
                    with patch.object(context_tools, 'list_ollama_models', return_value=(False, [])):
                        conn.request('POST', '/api/coach_chat', json.dumps({'message': 'Como está meu foco?'}).encode('utf-8'), headers)
                        cresp = conn.getresponse()
                        cdata = json.loads(cresp.read().decode('utf-8'))
                        self.assertEqual(cresp.status, 200)
                        self.assertTrue(cdata['ok'])
                        self.assertEqual(cdata['engine'], 'local')
                        self.assertTrue(len(cdata['reply']) > 10)

                    conn.request(
                        'POST',
                        '/api/mentor_feedback',
                        json.dumps({
                            'protocol': 'fragmentation',
                            'rating': 'practice',
                            'note': 'Estacionado: WhatsApp às 10:30 · Meta: fechar módulo',
                            'practice_completed': True,
                        }).encode('utf-8'),
                        headers,
                    )
                    mresp = conn.getresponse()
                    mdata = json.loads(mresp.read().decode('utf-8'))
                    self.assertEqual(mresp.status, 200)
                    self.assertTrue(mdata['ok'])
                    self.assertEqual(mdata['mentor_stats']['practices_done'], 1)
                    self.assertEqual(len(mdata['mentor_stats']['recent_notes']), 1)

                    conn.request('GET', '/api/evolution?days=7')
                    eresp = conn.getresponse()
                    edata = json.loads(eresp.read().decode('utf-8'))
                    self.assertEqual(eresp.status, 200)
                    self.assertIn('evolution', edata)
                    self.assertIn('autonomy', edata)

                    conn.request(
                        'POST',
                        '/api/reflection',
                        json.dumps({'mood': 'flow', 'text': 'Fechei os testes do backend'}).encode('utf-8'),
                        headers,
                    )
                    rresp = conn.getresponse()
                    rdata = json.loads(rresp.read().decode('utf-8'))
                    self.assertEqual(rresp.status, 200)
                    self.assertTrue(rdata['ok'])
                    self.assertEqual(rdata['reflections'][0]['text'], 'Fechei os testes do backend')

                    # Smart Pause adia notificação nativa quando em Google Meet (sem force)
                    server.store.live = {'app': 'Google Chrome', 'window_title': 'Google Meet - Aula UFRPE'}
                    conn.request(
                        'POST',
                        '/api/mentor_notify',
                        json.dumps({'title': 'Teste', 'message': 'Aviso'}).encode('utf-8'),
                        headers,
                    )
                    nresp = conn.getresponse()
                    ndata = json.loads(nresp.read().decode('utf-8'))
                    self.assertEqual(nresp.status, 200)
                    self.assertFalse(ndata['sent'])
                    self.assertTrue(ndata.get('deferred'))

                    conn.request('POST', '/api/mentor_ack', b'{}', headers)
                    aresp = conn.getresponse()
                    adata = json.loads(aresp.read().decode('utf-8'))
                    self.assertEqual(aresp.status, 200)
                    self.assertTrue(adata['ok'])

                    conn.request('GET', '/api/widget_ping')
                    presp = conn.getresponse()
                    pdata = json.loads(presp.read().decode('utf-8'))
                    self.assertEqual(presp.status, 200)
                    self.assertTrue(pdata['ok'])
                    conn.close()
            finally:
                server.shutdown()
                server.server_close()
                server.store.db.close()
                app.WindowsMonitor = original_win


if __name__ == '__main__':
    unittest.main()
