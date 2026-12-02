"""Compasso: local cross-platform focus companion (Windows, macOS, Linux).
Python standard library only — zero external pip dependencies required.
"""
import argparse
import ctypes as C
from contextlib import closing
import datetime as D
import hashlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
import math
import mimetypes
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
import sys
import threading
import time
import webbrowser

from context_tools import ContextManager, coach_dialogue, list_ollama_models
from platform_runtime import (
    INPUT_COUNTERS,
    MacOSMonitor,
    NullMonitor,
    WindowsMonitor,
    get_data_root,
    get_os_label,
    get_platform_id,
    launch_protected_browser,
    open_app_window,
    open_folder,
    register_windows_notifier,
    resolve_web_root,
    send_native_notification,
    set_startup as _platform_set_startup,
    startup_enabled as _platform_startup_enabled,
)

if os.name == 'nt':
    from ctypes import wintypes as W
else:
    W = None

FROZEN = bool(getattr(sys, 'frozen', False))
ASSETS = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent))
ROOT = Path(sys.executable).resolve().parent if FROZEN else Path(__file__).resolve().parent
DATA_ROOT = get_data_root(ROOT, FROZEN)
WEB_ROOT = resolve_web_root(ASSETS, ROOT)
EXTENSION_ROOT = ROOT / 'extension' if (ROOT / 'extension').is_dir() else ASSETS / 'extension'
PORT = int(os.environ.get('COMPASSO_PORT', '8765'))
CATEGORIES = {'focus', 'study', 'neutral', 'distraction'}
SAMPLE_EXTENSIONS = {
    'moves': 'INTEGER', 'mouse_distance': 'REAL', 'mouse_x': 'INTEGER', 'mouse_y': 'INTEGER',
    'window_id': 'TEXT', 'window_title': 'TEXT', 'window_key': 'TEXT',
    'gaze_direction': 'TEXT', 'gaze_x': 'REAL', 'gaze_y': 'REAL',
    'head_yaw': 'REAL', 'head_pitch': 'REAL', 'head_roll': 'REAL',
    'pose_points': 'INTEGER', 'shoulder_tilt': 'REAL', 'trunk_lean': 'REAL', 'hip_tilt': 'REAL',
    'elbow_left': 'REAL', 'elbow_right': 'REAL', 'knee_left': 'REAL', 'knee_right': 'REAL',
    'object_detected': 'INTEGER', 'object_label': 'TEXT',
}
DIST_TITLES = (
    'youtube', 'netflix', 'twitch', 'instagram', 'tiktok', 'whatsapp',
    'discord', 'twitter', 'x.com', 'facebook', 'reddit', 'shorts', 'reels',
)
STUDY_TITLE_HINTS = (
    'visual studio', 'vscode', '.py', '.js', '.ts', '.html', '.css', '.swift',
    'github', 'gitlab', 'stackoverflow', 'stack overflow', 'mdn', 'docs',
    'documentação', 'documentacao', 'documentation', 'pdf', 'aula', 'curso',
    'tutorial', 'lecture', 'estudo', 'projeto', 'relatorio', 'relatório',
    'artigo', 'paper', 'scholar', 'livro', 'overleaf', 'jupyter', 'colab',
    'moodle', 'sigaa', 'classroom', 'ufrpe', 'tcc', 'resumo', 'revisão',
    'revisao', 'exercício', 'exercicio', 'algoritmo', 'estrutura de dados',
    'python', 'javascript', 'typescript', 'sql', 'programming', 'learn', 'study',
)
ENTERTAINMENT_TITLE_HINTS = (
    'shorts', 'reels', 'tiktok', 'instagram', 'facebook', 'netflix',
    'prime video', 'disney+', 'crunchyroll', '9gag', 'kwai', 'vlog',
    'gameplay', 'memes', 'fofoca', 'twitch',
)
SMART_PAUSE_APPS = {
    'zoom', 'zoom.us', 'microsoft teams', 'teams', 'webex', 'facetime', 'obs', 'obs studio',
}
SMART_PAUSE_TITLE_HINTS = (
    'google meet', 'meet.google.com', 'zoom meeting', 'zoom workplace',
    'microsoft teams', 'teams.microsoft.com', 'webex', 'jitsi meet', 'whereby',
    'aula ao vivo', 'apresentação de slides', 'apresentacao de slides',
    'slide show', 'keynote — reprodução', 'transmissão ao vivo', 'transmissao ao vivo',
)
WORK_APPS = {
    # Windows & cross-platform IDEs/editors/productivity
    'code', 'visual studio code', 'devenv', 'pycharm64', 'pycharm', 'idea64', 'intellij idea',
    'webstorm64', 'webstorm', 'studio64', 'android studio', 'cursor', 'windsurf', 'antigravity',
    'grok build', 'simulator', 'qemu-system-aarch64', 'qemu-system-x86_64',
    'winword', 'microsoft word', 'excel', 'microsoft excel', 'powerpnt', 'microsoft powerpoint',
    'acad', 'blender', 'obsidian', 'notion', 'anki', 'acrobat', 'foxitreader', 'figma',
    # macOS native developer & academic apps
    'xcode', 'terminal', 'iterm2', 'warp', 'kitty', 'alacritty', 'zed', 'sublime text',
    'pages', 'numbers', 'keynote', 'preview', 'pré-visualização', 'notes', 'notas',
    'freeform', 'books', 'livros', 'goodnotes',
}
DIST_APPS = {
    'spotify', 'discord', 'steam', 'tv', 'music', 'música',
    'whatsapp', 'telegram', 'messages', 'mensagens',
}
HOBBY_SILENT_APPS = {
    'steam', 'epicgameslauncher', 'riotclientservices', 'spotify',
    'music', 'música', 'tv', 'netflix', 'vlc', 'crunchyroll',
}
_INVISIBLE_TEXT_RE = re.compile(r'[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]+')


def get_system_user_name():
    raw = clean_monitor_text(os.environ.get('USERNAME') or os.environ.get('USER') or '')
    cleaned = re.sub(r'[._-]+', ' ', raw).strip()
    first = cleaned.split()[0] if cleaned else ''
    if not first or first.lower() in ('root', 'admin', 'administrator', 'user', 'usuario', 'default'):
        return 'Estudante'
    return first[:24].capitalize()


def clean_monitor_text(value):
    return _INVISIBLE_TEXT_RE.sub('', str(value or '')).strip()


def normalize_live_snapshot(snap):
    out = dict(snap or {})
    app_name = clean_monitor_text(out.get('app', ''))
    title = clean_monitor_text(out.get('window_title', ''))
    # Janela própria do Compasso rodando em Chrome/Edge --app nunca deve poluir o tempo do navegador
    if title.lower().startswith('compasso') and app_name.lower() in (
        'google chrome', 'chrome', 'msedge', 'microsoft edge', 'brave browser', 'brave', 'chromium', 'arc', 'safari',
    ):
        app_name = 'Compasso'
    out['app'] = app_name or out.get('app', '')
    out['window_title'] = title
    return out


def detect_smart_pause(app, title):
    low_app = clean_monitor_text(app).lower()
    low_title = clean_monitor_text(title).lower()
    if low_app == 'compasso' or low_title.startswith('compasso'):
        return dict(active=False, reason='', label='')
    if low_app in SMART_PAUSE_APPS:
        return dict(active=True, reason='meeting_app', label=f'Reunião / Aula ({clean_monitor_text(app)})')
    if any(h in low_title for h in SMART_PAUSE_TITLE_HINTS):
        return dict(active=True, reason='meeting_title', label='Aula ao vivo / Chamada detectada')
    if 'discord' in low_app and any(k in low_title for k in ('chamada', 'call', 'voice', 'palco', 'stage', 'stream')):
        return dict(active=True, reason='voice_call', label='Chamada de voz / estudo em grupo')
    return dict(active=False, reason='', label='')


def classify_window_context(app, title, explicit):
    if explicit in ('focus', 'study'):
        return 'work', 'Foco confirmado'
    if explicit == 'distraction':
        return 'distraction', 'Distração confirmada'
    low_title = clean_monitor_text(title).lower()
    low_app = clean_monitor_text(app).lower()
    if low_app == 'compasso' or low_title.startswith('compasso'):
        return 'neutral', 'Painel do Compasso'
    sp = detect_smart_pause(app, title)
    if sp['active']:
        return 'work', sp['label']
    # Diferenciação contextual em plataformas híbridas (YouTube / Reddit)
    if 'youtube' in low_title or 'reddit' in low_title:
        if any(k in low_title for k in ENTERTAINMENT_TITLE_HINTS):
            return 'distraction', 'Entretenimento / Shorts'
        if any(k in low_title for k in STUDY_TITLE_HINTS):
            return 'work', 'Estudo em mídia (conteúdo educativo)'
        return 'distraction', 'Mídia / navegação aberta'
    if any(k in low_title for k in DIST_TITLES) or low_app in DIST_APPS:
        return 'distraction', 'App ou aba distrativa'
    if low_app in WORK_APPS or any(k in low_title for k in STUDY_TITLE_HINTS):
        return 'work', 'Ambiente de estudo / código'
    return 'neutral', 'Contexto neutro'


def infer_behavioral_role(app, title, explicit):
    return classify_window_context(app, title, explicit)[0]


def window_key(app, title):
    return hashlib.sha256((app + '\0' + title).encode('utf-8')).hexdigest()


def number(data, key, low=-180, high=180):
    value = data.get(key)
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError('Medida inválida: ' + key)
    value = float(value)
    if not math.isfinite(value) or not low <= value <= high:
        raise ValueError('Medida fora do intervalo: ' + key)
    return value


def create_monitor():
    if os.name == 'nt':
        return WindowsMonitor()
    if sys.platform == 'darwin':
        return MacOSMonitor()
    return NullMonitor()


class Store:
    def __init__(self, path):
        self.lock = threading.RLock()
        existed = str(path) != ':memory:' and Path(path).is_file() and Path(path).stat().st_size > 0
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript('''
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY, started TEXT, ended TEXT,
              project TEXT, goal INTEGER, status TEXT);
            CREATE TABLE IF NOT EXISTS samples(id INTEGER PRIMARY KEY, session_id INTEGER, ts TEXT,
              seconds REAL, app TEXT, idle REAL, keys INTEGER, clicks INTEGER, scroll INTEGER,
              face INTEGER, centered INTEGER, posture INTEGER, blinks INTEGER);
            CREATE TABLE IF NOT EXISTS categories(app TEXT PRIMARY KEY, category TEXT);
            CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
            CREATE TABLE IF NOT EXISTS window_categories(window_key TEXT PRIMARY KEY, category TEXT);
            CREATE TABLE IF NOT EXISTS intervention_feedback(
              id INTEGER PRIMARY KEY, ts TEXT, protocol TEXT, trigger_key TEXT,
              rating TEXT, note TEXT, practice_completed INTEGER DEFAULT 0, persona TEXT DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS reflections(
              id INTEGER PRIMARY KEY, ts TEXT, day TEXT, session_id INTEGER,
              mood TEXT DEFAULT 'flow', text TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS alert_feedback(
              id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, alert_id TEXT,
              protocol TEXT, title TEXT, message TEXT, accurate INTEGER NOT NULL,
              note TEXT DEFAULT '', source TEXT DEFAULT 'panel'
            );
            CREATE TABLE IF NOT EXISTS pilot_survey(
              id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, first_run_ts REAL,
              elapsed_seconds REAL, rating INTEGER, usefulness INTEGER,
              intrusiveness INTEGER, accuracy_perception INTEGER,
              comment TEXT DEFAULT '', platform TEXT DEFAULT '', app_version TEXT DEFAULT '4.2.0'
            );
        ''')
        columns = {r[1] for r in self.db.execute('PRAGMA table_info(samples)')}
        missing = {name: kind for name, kind in SAMPLE_EXTENSIONS.items() if name not in columns}
        session_columns = {r[1] for r in self.db.execute('PRAGMA table_info(sessions)')}
        session_missing = {name: kind for name, kind in {'objective': 'TEXT', 'options': 'TEXT'}.items() if name not in session_columns}
        if missing or session_missing:
            if existed:
                backup_path = str(path) + ('.before-v3.1-' if missing else '.before-v4-') + str(time.time_ns()) + '.bak'
                with closing(sqlite3.connect(backup_path)) as backup:
                    self.db.backup(backup)
            with self.db:
                for name, kind in missing.items():
                    self.db.execute(f'ALTER TABLE samples ADD COLUMN {name} {kind}')
                for name, kind in session_missing.items():
                    self.db.execute(f'ALTER TABLE sessions ADD COLUMN {name} {kind}')
                self.db.execute('PRAGMA user_version=3')
        self.db.execute("UPDATE sessions SET status='interrupted', ended=? WHERE ended IS NULL", (self.now(),))
        self.db.commit()
        self.active = None
        self.paused = False
        self.camera = {}
        self.token = secrets.token_urlsafe(32)
        self.monitor = create_monitor()
        self.live = normalize_live_snapshot(self.monitor.snapshot())
        self.previous = self.live.copy()
        self.last = time.monotonic()
        self.report_cache = None
        self.streak = dict(role='neutral', app='', title='', seconds=0.0, last_work_app='', last_work_title='', last_work_seconds=0.0, object_seconds=0.0)
        self.coaching = None
        self.coaching_cooldown = 0.0
        self.flow_cooldown = 0.0
        self.last_native_notify = 0.0
        self.bg_mentor = dict(
            last_eval=0.0, last_fired={}, switch_times=[], work_streak_sec=0.0,
            away_sec=0.0, last_app='', pending=None, notify_os=False, phone_down_sec=0.0,
        )
        self.pending_alert_feedback = None
        first_run = self._load_setting_json('pilot_first_run_ts', None)
        if not isinstance(first_run, (int, float)) or first_run <= 0:
            first_run = float(time.time())
            self._save_setting_json('pilot_first_run_ts', first_run)
        self.pilot_first_run_ts = float(first_run)
        self.vision_daemon = None
        self.vision_state = dict(
            enabled=self._load_setting_json('vision_enabled', True),
            mesh_only=self._load_setting_json('vision_mesh_only', False),
            manual_smart_pause=False,
            calibration=self._load_setting_json('vision_calibration', None),
            calibration_version=1,
            worker_heartbeat=0.0,
            worker_status='off',
            worker_error='',
            eco_badge='2º plano contínuo',
            points=0,
            blinks_total=0,
            calibrated=False,
            mood={},
            metrics={},
            raw=None,
            preview_wanted_until=0.0,
            calibrating_until=0.0,
            preview_jpeg=b'',
            preview_seq=0,
        )
        self.vision_state['calibrated'] = bool(self.vision_state['calibration'])
        self.context = ContextManager(self, ROOT, Path(path).resolve().parent)

    def _load_setting_json(self, key, default=None):
        try:
            row = self.db.execute('SELECT value FROM settings WHERE key=?', (key,)).fetchone()
            if row and row[0] is not None:
                return json.loads(row[0])
        except Exception:
            pass
        return default

    def _save_setting_json(self, key, value):
        if value is None:
            self.db.execute('DELETE FROM settings WHERE key=?', (key,))
        else:
            self.db.execute('INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)', (key, json.dumps(value)))
        self.db.commit()

    def _is_meeting_paused_for_camera(self):
        vs = self.vision_state
        if vs.get('manual_smart_pause'):
            return True
        sp = detect_smart_pause(self.live.get('app', ''), self.live.get('window_title', ''))
        return bool(sp.get('active'))

    def vision_worker_ping(self, data):
        with self.lock:
            now = time.monotonic()
            vs = self.vision_state
            vs['worker_heartbeat'] = now
            if isinstance(data, dict):
                if 'status' in data:
                    vs['worker_status'] = str(data.get('status') or 'starting')[:32]
                if 'error' in data:
                    vs['worker_error'] = str(data.get('error') or '')[:200]
                if 'eco_badge' in data:
                    vs['eco_badge'] = str(data.get('eco_badge') or '')[:60]
                if 'points' in data:
                    try:
                        vs['points'] = max(0, int(data.get('points') or 0))
                    except (ValueError, TypeError):
                        pass
                if 'blinks_total' in data:
                    try:
                        vs['blinks_total'] = max(0, int(data.get('blinks_total') or 0))
                    except (ValueError, TypeError):
                        pass
                if 'calibrated' in data:
                    vs['calibrated'] = bool(data.get('calibrated'))
                if isinstance(data.get('mood'), dict):
                    vs['mood'] = data['mood']
                if isinstance(data.get('metrics'), dict):
                    vs['metrics'] = data['metrics']
                if data.get('raw') is not None and isinstance(data.get('raw'), dict):
                    vs['raw'] = data['raw']
                elif now > vs['preview_wanted_until'] and now > vs['calibrating_until']:
                    vs['raw'] = None
            if now > vs['preview_wanted_until']:
                vs['preview_jpeg'] = b''
            return dict(
                ok=True,
                enabled=bool(vs['enabled']),
                meeting_paused=self._is_meeting_paused_for_camera(),
                preview_wanted=now <= vs['preview_wanted_until'],
                mesh_only=bool(vs['mesh_only']),
                calibrating=now <= vs['calibrating_until'],
                calibration=vs['calibration'],
                calibration_version=vs['calibration_version'],
            )

    def vision_store_frame(self, jpeg_bytes):
        with self.lock:
            now = time.monotonic()
            vs = self.vision_state
            if now <= vs['preview_wanted_until'] + 2.0 and jpeg_bytes:
                vs['preview_jpeg'] = bytes(jpeg_bytes)
                vs['preview_seq'] += 1
            return dict(ok=True, seq=vs['preview_seq'])

    def vision_get_frame(self):
        with self.lock:
            now = time.monotonic()
            vs = self.vision_state
            vs['preview_wanted_until'] = now + 4.5
            return vs['preview_jpeg'], vs['preview_seq']

    def vision_control(self, data):
        with self.lock:
            now = time.monotonic()
            vs = self.vision_state
            data = data or {}
            if 'enabled' in data:
                en = bool(data['enabled'])
                vs['enabled'] = en
                self._save_setting_json('vision_enabled', en)
                if not en:
                    vs['worker_status'] = 'off'
                    vs['points'] = 0
                    vs['preview_jpeg'] = b''
                    self.camera = {}
                else:
                    vs['worker_status'] = 'starting'
                if self.vision_daemon is not None:
                    self.vision_daemon.set_enabled(en)
            if 'mesh_only' in data:
                mo = bool(data['mesh_only'])
                vs['mesh_only'] = mo
                self._save_setting_json('vision_mesh_only', mo)
            if 'manual_smart_pause' in data:
                vs['manual_smart_pause'] = bool(data['manual_smart_pause'])
            if 'calibrating' in data:
                vs['calibrating_until'] = (now + 45.0) if data['calibrating'] else 0.0
            if data.get('preview_ping'):
                vs['preview_wanted_until'] = now + 4.5
            return dict(ok=True, vision_daemon=self.vision_daemon_status())

    def vision_set_calibration(self, data):
        with self.lock:
            vs = self.vision_state
            cal = (data or {}).get('calibration')
            if cal is not None and not isinstance(cal, dict):
                raise ValueError('Calibração inválida')
            vs['calibration'] = cal
            vs['calibrated'] = bool(cal)
            vs['calibration_version'] += 1
            self._save_setting_json('vision_calibration', cal)
            return dict(ok=True, calibrated=vs['calibrated'], calibration_version=vs['calibration_version'])

    def vision_daemon_status(self):
        with self.lock:
            now = time.monotonic()
            vs = self.vision_state
            daemon = self.vision_daemon
            available = bool(daemon and daemon.available)
            running = bool(daemon and daemon.is_running())
            worker_alive = (now - vs['worker_heartbeat']) < 6.0
            meeting_paused = self._is_meeting_paused_for_camera()
            if now > vs['preview_wanted_until'] + 1.5 and vs['preview_jpeg']:
                vs['preview_jpeg'] = b''
            status = vs['worker_status'] if worker_alive else ('starting' if (running and vs['enabled']) else 'off')
            return dict(
                available=available,
                running=running,
                enabled=bool(vs['enabled']),
                worker_alive=worker_alive,
                status=status,
                error=vs['worker_error'],
                eco_badge=vs['eco_badge'],
                points=vs['points'],
                blinks_total=vs['blinks_total'],
                calibrated=bool(vs['calibrated']),
                mesh_only=bool(vs['mesh_only']),
                meeting_paused=meeting_paused,
                mood=vs['mood'],
                metrics=vs['metrics'],
                raw=vs['raw'] if (now <= vs['preview_wanted_until'] or now <= vs['calibrating_until']) else None,
                preview_seq=vs['preview_seq'],
            )

    def ensure_autonomous_session(self, register_startup=False, enable_os_notify=True):
        """Pré-configura o Compasso para rodar 100% no piloto automático desde a inicialização."""
        with self.lock:
            self.bg_mentor['notify_os'] = bool(enable_os_notify)
            if register_startup:
                row = self.db.execute("SELECT value FROM settings WHERE key='startup_bootstrapped'").fetchone()
                if not row:
                    try:
                        if not startup_enabled():
                            set_startup(True)
                    except Exception:
                        pass
                    self.db.execute("INSERT OR REPLACE INTO settings(key, value) VALUES('startup_bootstrapped', '1')")
                    self.db.commit()
            if not self.active:
                cur = self.db.execute(
                    "INSERT INTO sessions(started,project,goal,status,objective,options) VALUES(?,?,0,'active',?,?)",
                    (
                        self.now(),
                        'Uso Contínuo (IA · Automático)',
                        'Acompanhamento contínuo e reeducação cognitiva automática',
                        json.dumps(self.context.validate_options({})),
                    ),
                )
                self.active, self.paused = cur.lastrowid, False
                self.db.commit()
                self.report_cache = None
                self.last = time.monotonic()
                self.previous = normalize_live_snapshot(self.monitor.snapshot())
            return self.active

    def acknowledge_pending_intervention(self):
        with self.lock:
            self.bg_mentor['pending'] = None
            return dict(ok=True)

    def register_alert_for_feedback(self, protocol, title, message, alert_id=None, source='background'):
        with self.lock:
            aid = str(alert_id or f'al_{int(time.time() * 1000)}')[:64]
            proto = str(protocol or 'general').strip()[:40]
            self.pending_alert_feedback = dict(
                id=aid,
                ts=self.now(),
                protocol=proto,
                title=clean_monitor_text(title or 'Compasso · Análise')[:140],
                message=clean_monitor_text(message or '')[:320],
                source=str(source or 'background')[:32],
            )
            return dict(self.pending_alert_feedback)

    def dismiss_pending_alert_feedback(self, alert_id=None):
        with self.lock:
            cur = self.pending_alert_feedback
            if cur and (not alert_id or str(cur.get('id')) == str(alert_id)):
                self.pending_alert_feedback = None
            return dict(ok=True)

    @staticmethod
    def pilot_survey_threshold_seconds():
        raw = os.environ.get('COMPASSO_PILOT_SURVEY_SECONDS')
        if raw:
            try:
                val = int(raw)
                if val >= 5:
                    return val
            except ValueError:
                pass
        return 3600

    def pilot_feedback_status(self, now_epoch=None):
        now_ep = float(time.time() if now_epoch is None else now_epoch)
        threshold = self.pilot_survey_threshold_seconds()
        with self.lock:
            elapsed = max(0.0, now_ep - float(self.pilot_first_run_ts or now_ep))
            completed = bool(self._load_setting_json('pilot_survey_completed', False))
            dismissed = bool(self._load_setting_json('pilot_survey_dismissed', False))
            snooze_until = float(self._load_setting_json('pilot_survey_snooze_until', 0.0) or 0.0)
            due = (elapsed >= threshold) and (not completed) and (not dismissed) and (now_ep >= snooze_until)
            fb_rows = [dict(r) for r in self.db.execute(
                'SELECT id, ts, alert_id, protocol, title, message, accurate, note, source '
                'FROM alert_feedback ORDER BY id DESC LIMIT 200'
            )]
            surveys = [dict(r) for r in self.db.execute(
                'SELECT id, ts, first_run_ts, elapsed_seconds, rating, usefulness, intrusiveness, '
                'accuracy_perception, comment, platform, app_version '
                'FROM pilot_survey ORDER BY id DESC LIMIT 20'
            )]
            hits = sum(1 for r in fb_rows if int(r.get('accurate') or 0) == 1)
            misses = sum(1 for r in fb_rows if int(r.get('accurate') or 0) == 0)
            total = hits + misses
            by_proto = {}
            for r in fb_rows:
                p = r.get('protocol') or 'general'
                entry = by_proto.setdefault(p, dict(hits=0, misses=0, total=0))
                if int(r.get('accurate') or 0) == 1:
                    entry['hits'] += 1
                else:
                    entry['misses'] += 1
                entry['total'] += 1
            for entry in by_proto.values():
                entry['accuracy_pct'] = round(100 * entry['hits'] / entry['total']) if entry['total'] else None
            pending = dict(self.pending_alert_feedback) if self.pending_alert_feedback else None
            return dict(
                first_run_ts=self.pilot_first_run_ts,
                elapsed_seconds=round(elapsed, 1),
                elapsed_minutes=round(elapsed / 60.0, 1),
                survey_threshold_seconds=threshold,
                remaining_seconds=max(0, round(threshold - elapsed)),
                survey_due=due,
                survey_completed=completed,
                survey_dismissed=dismissed,
                survey_snooze_until=snooze_until,
                survey_count=len(surveys),
                latest_survey=surveys[0] if surveys else None,
                pending_alert=pending,
                accuracy=dict(
                    total=total,
                    hits=hits,
                    misses=misses,
                    accuracy_pct=round(100 * hits / total) if total else None,
                    by_protocol=by_proto,
                    recent=fb_rows[:12],
                ),
            )

    def record_alert_feedback(self, data):
        payload = data or {}
        if 'accurate' not in payload:
            raise ValueError('Informe se a análise acertou (accurate: true/false).')
        accurate = 1 if bool(payload.get('accurate')) else 0
        with self.lock:
            cur = self.pending_alert_feedback or {}
            alert_id = str(payload.get('alert_id') or cur.get('id') or f'al_{int(time.time() * 1000)}')[:64]
            protocol = str(payload.get('protocol') or cur.get('protocol') or 'general').strip()[:40]
            if protocol not in ('fatigue', 'fragmentation', 'stuck', 'recall', 'smartphone', 'posture', 'object_alert', 'general'):
                protocol = 'general'
            title = clean_monitor_text(payload.get('title') or cur.get('title') or 'Compasso · Alerta')[:140]
            message = clean_monitor_text(payload.get('message') or cur.get('message') or '')[:320]
            note = clean_monitor_text(payload.get('note') or '')[:400]
            source = str(payload.get('source') or cur.get('source') or 'panel').strip()[:32]
            ts_now = self.now()
            self.db.execute(
                'INSERT INTO alert_feedback(ts, alert_id, protocol, title, message, accurate, note, source) '
                'VALUES(?,?,?,?,?,?,?,?)',
                (ts_now, alert_id, protocol, title, message, accurate, note, source),
            )
            # Sincroniza com a auto-calibração científica (intervention_feedback)
            mentor_proto = protocol if protocol in ('fatigue', 'fragmentation', 'stuck', 'recall', 'general') else (
                'stuck' if protocol in ('smartphone', 'object_alert') else 'fatigue' if protocol == 'posture' else 'general'
            )
            self.db.execute(
                'INSERT INTO intervention_feedback(ts, protocol, trigger_key, rating, note, practice_completed, persona) '
                'VALUES(?,?,?,?,?,?,?)',
                (
                    ts_now,
                    mentor_proto,
                    f'alert:{protocol}',
                    'helpful' if accurate else 'dismiss',
                    note or (f'Acertou: {title}' if accurate else f'Errou: {title}'),
                    0,
                    f'pilot:{source}',
                ),
            )
            self.db.commit()
            if cur and (not payload.get('alert_id') or str(cur.get('id')) == str(alert_id)):
                self.pending_alert_feedback = None
            self.bg_mentor['pending'] = None
            self.report_cache = None
            ms = self.mentor_stats()
            return dict(
                ok=True,
                accurate=bool(accurate),
                pilot_feedback=self.pilot_feedback_status(),
                mentor_stats={k: v for k, v in ms.items() if k != 'today_rows'},
            )

    def record_pilot_survey(self, data, now_epoch=None):
        payload = data or {}
        now_ep = float(time.time() if now_epoch is None else now_epoch)
        action = str(payload.get('action') or 'submit').strip().lower()
        with self.lock:
            if action == 'snooze':
                minutes = max(5, min(180, int(payload.get('minutes') or 30)))
                self._save_setting_json('pilot_survey_snooze_until', now_ep + minutes * 60.0)
                return dict(ok=True, action='snooze', pilot_feedback=self.pilot_feedback_status(now_ep))
            if action == 'dismiss':
                self._save_setting_json('pilot_survey_dismissed', True)
                return dict(ok=True, action='dismiss', pilot_feedback=self.pilot_feedback_status(now_ep))

            def _score(key, default=None):
                val = payload.get(key)
                if val is None or val == '':
                    return default
                iv = int(val)
                if not 1 <= iv <= 5:
                    raise ValueError(f'Nota inválida para {key} (use de 1 a 5).')
                return iv

            rating = _score('rating')
            if rating is None:
                raise ValueError('Selecione uma nota geral de 1 a 5.')
            usefulness = _score('usefulness', rating)
            intrusiveness = _score('intrusiveness', 4)
            accuracy_perception = _score('accuracy_perception', usefulness)
            comment = clean_monitor_text(payload.get('comment') or '')[:1000]
            elapsed = max(0.0, now_ep - float(self.pilot_first_run_ts or now_ep))
            self.db.execute(
                'INSERT INTO pilot_survey(ts, first_run_ts, elapsed_seconds, rating, usefulness, '
                'intrusiveness, accuracy_perception, comment, platform, app_version) '
                'VALUES(?,?,?,?,?,?,?,?,?,?)',
                (
                    self.now(), self.pilot_first_run_ts, round(elapsed, 1),
                    rating, usefulness, intrusiveness, accuracy_perception,
                    comment, get_platform_id(), '4.2.0',
                ),
            )
            self._save_setting_json('pilot_survey_completed', True)
            self._save_setting_json('pilot_survey_dismissed', False)
            self._save_setting_json('pilot_survey_snooze_until', 0.0)
            self.db.commit()
            return dict(ok=True, action='submit', pilot_feedback=self.pilot_feedback_status(now_ep))

    def pilot_export_payload(self):
        with self.lock:
            pf = self.pilot_feedback_status()
            ms = self.mentor_stats()
            fb_rows = [dict(r) for r in self.db.execute(
                'SELECT id, ts, alert_id, protocol, title, message, accurate, note, source '
                'FROM alert_feedback ORDER BY id ASC'
            )]
            surveys = [dict(r) for r in self.db.execute(
                'SELECT id, ts, first_run_ts, elapsed_seconds, rating, usefulness, intrusiveness, '
                'accuracy_perception, comment, platform, app_version '
                'FROM pilot_survey ORDER BY id ASC'
            )]
            return dict(
                format='compasso-pilot-v1',
                exported=self.now(),
                app_version='4.2.0',
                platform=get_platform_id(),
                os_label=get_os_label(),
                privacy_note='Exportacao de piloto sem titulos de janelas ou capturas de tela.',
                elapsed_minutes=pf['elapsed_minutes'],
                accuracy_summary={k: v for k, v in pf['accuracy'].items() if k != 'recent'},
                mentor_stats={k: v for k, v in ms.items() if k not in ('today_rows', 'recent_notes')},
                autonomy=self.autonomy_profile(),
                alert_feedback=fb_rows,
                pilot_surveys=surveys,
            )

    @staticmethod
    def now():
        return D.datetime.now().astimezone().isoformat(timespec='seconds')

    def tick(self):
        with self.lock:
            now = time.monotonic()
            delta = now - self.last
            self.last = now
            self.live = normalize_live_snapshot(self.monitor.snapshot())
            counts = {k: max(0, self.live.get(k, 0) - self.previous.get(k, 0)) for k in INPUT_COUNTERS}
            self.previous = self.live.copy()
            if not self.active or self.paused or delta > 3:
                return
            cam = self.camera if now - self.camera.get('received', 0) < 4 else {}
            sample = dict(
                session_id=self.active, ts=self.now(), seconds=delta, app=self.live['app'],
                idle=self.live['idle'], **counts, **{k: cam.get(k) for k in ('face', 'centered', 'posture')},
                blinks=cam.get('blinks', 0), mouse_x=self.live.get('mouse_x'), mouse_y=self.live.get('mouse_y'),
                window_id=self.live.get('window_id', ''), window_title=self.live.get('window_title', ''),
                window_key=window_key(self.live['app'], self.live.get('window_title', '')),
            )
            sample.update({k: cam.get(k) for k in SAMPLE_EXTENSIONS if k not in sample})
            self.db.execute(f'INSERT INTO samples({",".join(sample)}) VALUES({",".join("?" for _ in sample)})', tuple(sample.values()))
            self.camera['blinks'] = 0
            self.db.commit()
            self._update_coaching(now, delta, sample, cam)

    def _update_coaching(self, now, delta, sample, cam):
        cat = self.live_category()
        role = infer_behavioral_role(sample['app'], sample['window_title'], cat)
        st = self.streak
        if cam.get('object_detected'):
            st['object_seconds'] += delta
        else:
            st['object_seconds'] = max(0.0, st['object_seconds'] - delta * 0.5)
        if role == st['role'] and sample['app'] == st['app']:
            st['seconds'] += delta
            if sample['window_title']:
                st['title'] = sample['window_title']
        else:
            if st['role'] == 'work' and st['seconds'] >= 10:
                st['last_work_app'] = st['app']
                st['last_work_title'] = st['title'] or st['app']
                st['last_work_seconds'] = st['seconds']
            st['role'] = role
            st['app'] = sample['app']
            st['title'] = sample['window_title'] or sample['app']
            st['seconds'] = delta
        if role == 'distraction' and st['seconds'] >= 90 and now - self.coaching_cooldown > 180:
            origin = st['last_work_title'] or st['last_work_app'] or 'seu projeto'
            work_min = max(1, round(st['last_work_seconds'] / 60)) if st['last_work_seconds'] else 5
            self.coaching_cooldown = now
            self.coaching = dict(
                id=int(time.time()), kind='support',
                title='Precisa de ajuda para dar andamento ao seu projeto?',
                message=f'Notamos que você esteve em "{origin}" por cerca de {work_min} min e migrou para "{st["title"]}". Essa atividade gerou algum bloqueio ou desconforto? Podemos dividir em uma etapa menor de 10 minutos para destravar.',
                from_context=origin, to_context=st['title'], seconds=round(st['seconds']),
            )
        elif st['object_seconds'] >= 20 and now - self.coaching_cooldown > 180:
            self.coaching_cooldown = now
            st['object_seconds'] = 0.0
            label = cam.get('object_label') or 'celular'
            self.coaching = dict(
                id=int(time.time()), kind='object_alert',
                title='Objeto de distração detectado na câmera',
                message=f'A visão local identificou uso contínuo de {label} durante o bloco de foco. Precisa de uma pausa curta ou quer retomar seu objetivo?',
                from_context=st['last_work_title'] or 'Sessão ativa',
                to_context=f'Objeto ({label})', seconds=20,
            )
            self.register_alert_for_feedback(
                protocol='object_alert',
                title=self.coaching['title'],
                message=self.coaching['message'],
                source='camera',
            )
        elif role == 'work' and st['seconds'] >= 300 and now - self.flow_cooldown > 600:
            self.flow_cooldown = now
            mins = max(5, round(st['seconds'] / 60))
            self.coaching = dict(
                id=int(time.time()), kind='praise',
                title='Excelente foco e domínio da atividade!',
                message=f'Parabéns! Você manteve {mins} minutos de foco contínuo e consistente em "{st["title"]}", demonstrando ótimo ritmo e habilidade.',
                from_context=st['title'], to_context='', seconds=round(st['seconds']),
            )
        self._evaluate_background_mentor(now, delta, sample, role)

    def _fire_bg_intervention(self, now, protocol, title, message, cite):
        bm = self.bg_mentor
        bm['last_fired'][protocol] = now
        aid = f'bg_{int(time.time() * 1000)}'
        bm['pending'] = dict(
            id=int(time.time()),
            alert_id=aid,
            ts=self.now(),
            protocol=protocol,
            title=title,
            message=message,
            cite=cite,
            source='background',
        )
        self.register_alert_for_feedback(
            protocol=protocol,
            title=title,
            message=message,
            alert_id=aid,
            source='background',
        )
        if bm.get('notify_os') and (now - self.last_native_notify >= 180):
            try:
                if send_native_notification(title=title, message=message, subtitle='Compasso · Mentor Automático'):
                    self.last_native_notify = now
            except Exception:
                pass

    def _evaluate_background_mentor(self, now, delta, sample, role):
        """Motor científico autônomo (JITAI) em segundo plano — funciona mesmo com a janela minimizada."""
        bm = self.bg_mentor
        app_name = clean_monitor_text(sample.get('app', ''))
        low_app = app_name.lower()
        title = clean_monitor_text(sample.get('window_title', ''))
        idle_s = float(sample.get('idle') or 0.0)

        # Rastreia alternâncias reais entre aplicativos (últimos 10 min)
        if app_name and low_app != 'compasso':
            if bm['last_app'] and bm['last_app'].lower() != low_app:
                bm['switch_times'].append(now)
            bm['last_app'] = app_name
        bm['switch_times'] = [t for t in bm['switch_times'] if now - t <= 600.0]

        is_hobby = low_app in HOBBY_SILENT_APPS
        is_smart_pause = detect_smart_pause(app_name, title)['active']
        is_away = idle_s >= 60.0 or is_hobby

        if is_away:
            bm['away_sec'] += delta
            if bm['away_sec'] >= 90.0:
                bm['work_streak_sec'] = 0.0
            return

        prev_away = bm['away_sec']
        bm['away_sec'] = 0.0

        if role == 'work':
            bm['work_streak_sec'] += delta
        elif role == 'distraction' and self.streak['seconds'] >= 90.0:
            bm['work_streak_sec'] = max(0.0, bm['work_streak_sec'] - delta)

        if is_smart_pause:
            bm['phone_down_sec'] = 0.0
            return

        # Detecção anti-celular contínua em 2º plano (mesmo com o Painel fechado)
        cam_fresh = self.camera if (now - self.camera.get('received', 0.0)) < 6.0 else None
        if cam_fresh and cam_fresh.get('face') and idle_s >= 7.0:
            hp = cam_fresh.get('head_pitch')
            gd = cam_fresh.get('gaze_direction')
            gy = cam_fresh.get('gaze_y')
            steep_down = (hp is not None and hp > 21.0)
            gaze_down = (gd == 'down' and gy is not None and gy > 0.85 and (hp is None or hp > 14.0))
            if steep_down or gaze_down:
                bm['phone_down_sec'] = bm.get('phone_down_sec', 0.0) + delta
                if bm['phone_down_sec'] >= 7.0 and (now - bm['last_fired'].get('phone', 0.0)) >= 45.0:
                    bm['phone_down_sec'] = 0.0
                    bm['last_fired']['phone'] = now
                    self._fire_bg_intervention(
                        now,
                        protocol='stuck',
                        title='Compasso · Alerta anti-celular',
                        message='Olhar abaixo da tela (>7s sem digitar). Segundo Leroy (2009), checar o celular cria Resíduo de Atenção — retome o foco na tela.',
                        cite='Leroy (2009) · Resíduo de Atenção',
                    )
            else:
                bm['phone_down_sec'] = 0.0
        else:
            bm['phone_down_sec'] = 0.0

        if now - bm['last_eval'] < 20.0:
            return
        bm['last_eval'] = now

        ms = self.mentor_stats()
        au = self.report_cache[2].get('autonomy') if self.report_cache else None
        offset_min = int(ms.get('sensitivity_offset') or 0)
        fading_min = int((au or {}).get('fading_bonus_min') or 0)
        cooldown_sec = max(8, 15 + offset_min + fading_min) * 60.0

        # 1. Retorno após pausa longa (>= 5 min) -> Recuperação Ativa (Roediger & Karpicke, 2006)
        if role == 'work' and prev_away >= 300.0 and (now - bm['last_fired'].get('recall', 0.0)) >= cooldown_sec:
            self._fire_bg_intervention(
                now,
                protocol='recall',
                title='Compasso · Retomada com Recuperação Ativa',
                message='Bom retorno! Antes de reler tudo, tente lembrar por 45s onde parou (Roediger & Karpicke, 2006).',
                cite='Roediger & Karpicke (2006) · Dunlosky et al. (2013)',
            )
            return

        # 2. Fadiga sustentada -> Pausa Restauradora (Albulescu et al., 2022)
        fatigue_sec = max(25, 40 + offset_min + fading_min) * 60.0
        if role == 'work' and bm['work_streak_sec'] >= fatigue_sec and (now - bm['last_fired'].get('fatigue', 0.0)) >= cooldown_sec:
            mins = max(25, round(bm['work_streak_sec'] / 60.0))
            self._fire_bg_intervention(
                now,
                protocol='fatigue',
                title='Compasso · Fadiga elevada detectada',
                message=f'Você está há ~{mins} min seguidos em foco contínuo. Segundo Albulescu et al. (2022), uma pausa restauradora de 5 min agora evita retrabalho.',
                cite='Albulescu et al. (2022, PLOS ONE) · Yerkes-Dodson',
            )
            return

        # 3. Fragmentação / Resíduo de Atenção (Leroy, 2009)
        if len(bm['switch_times']) >= 18 and (now - bm['last_fired'].get('fragmentation', 0.0)) >= cooldown_sec:
            cnt = len(bm['switch_times'])
            self._fire_bg_intervention(
                now,
                protocol='fragmentation',
                title='Compasso · Atenção fragmentada',
                message=f'Foram {cnt} trocas de aplicativo nos últimos 10 min. Segundo Leroy (2009), isso cria Resíduo de Atenção — faça 30s de Estacionamento de Pensamentos.',
                cite='Leroy (2009) · Efeito Zeigarnik',
            )
            return

        # 4. Travamento / fuga de trabalho -> distração (Sweller, 1988)
        if role == 'distraction' and self.streak['seconds'] >= 90.0 and self.streak['last_work_seconds'] >= 120.0 and (now - bm['last_fired'].get('stuck', 0.0)) >= cooldown_sec:
            origin = self.streak['last_work_app'] or 'seu estudo'
            self._fire_bg_intervention(
                now,
                protocol='stuck',
                title='Compasso · Protocolo anti-travamento',
                message=f'Notamos saída de {origin} para {app_name}. Pela Carga Cognitiva (Sweller, 1988), isolar 1 hipótese em 5 min destrava mais rápido.',
                cite='Sweller (1988) · Zimmerman (2002)',
            )

    def category(self, app):
        row = self.db.execute('SELECT category FROM categories WHERE app=?', (app,)).fetchone()
        return row[0] if row else 'neutral'

    def live_category(self):
        key = window_key(self.live['app'], self.live.get('window_title', ''))
        row = self.db.execute('SELECT category FROM window_categories WHERE window_key=?', (key,)).fetchone()
        return row[0] if row else self.category(self.live['app'])

    def report(self, day=None, session_id=None):
        day = day or D.date.today().isoformat()
        try:
            D.date.fromisoformat(day)
        except ValueError:
            raise ValueError('Data inválida')
        query = 'SELECT * FROM samples WHERE substr(ts,1,10)=?'
        params = [day]
        if session_id is not None:
            query += ' AND session_id=?'
            params.append(session_id)
        rows = [dict(r) for r in self.db.execute(query + ' ORDER BY id', params)]
        category_map = dict(self.db.execute('SELECT app,category FROM categories'))
        window_category_map = dict(self.db.execute('SELECT window_key,category FROM window_categories'))
        apps, cats = {}, {k: 0 for k in CATEGORIES}
        windows = {}
        gaze_directions = {k: 0 for k in ('center', 'left', 'right', 'up', 'down')}
        gaze_coverage = pose_coverage = head_coverage = mouse_distance = object_seconds = 0
        moves = window_switches = blinks = object_events = 0
        vision_distraction_sec = gaze_away_during_work_sec = posture_drop_during_work_sec = low_input_gaze_away_sec = 0.0
        objects_breakdown = {}
        total = face = centered = posture = switches = keys = clicks = scroll = idle = 0
        prev = None
        segments = []
        prev_obj = False
        for r in rows:
            sec = r['seconds']
            category = window_category_map.get(r['window_key'], category_map.get(r['app'], 'neutral'))
            r['category'] = category
            role = infer_behavioral_role(r['app'], r.get('window_title', ''), category)
            r['role'] = role
            total += sec
            cats[category] += sec
            if r.get('object_detected') == 1:
                object_seconds += sec
                lbl = r.get('object_label') or 'celular'
                objects_breakdown[lbl] = objects_breakdown.get(lbl, 0) + sec
                if not prev_obj:
                    object_events += 1
                prev_obj = True
            else:
                prev_obj = False
            ctx_label = r.get('window_title') or r['app']
            if segments and segments[-1]['session_id'] == r['session_id'] and segments[-1]['role'] == role and segments[-1]['app'] == r['app']:
                segments[-1]['seconds'] += sec
                if r.get('window_title') and not segments[-1]['title']:
                    segments[-1]['title'] = r['window_title']
            else:
                segments.append(dict(session_id=r['session_id'], role=role, category=category, app=r['app'], title=ctx_label, seconds=sec, ts=r['ts']))
            app = apps.setdefault(r['app'], dict(app=r['app'], seconds=0, category=category, categories={k: 0 for k in CATEGORIES}))
            app['seconds'] += sec
            app['categories'][category] += sec
            if app['category'] != category:
                app['category'] = 'mixed'
            if r['window_id']:
                context = (r['window_id'], r['window_title'])
                window = windows.setdefault(context, dict(id=r['window_id'], key=r['window_key'], app=r['app'], title=r['window_title'], seconds=0, category=category))
                window['seconds'] += sec
            if prev and prev['session_id'] == r['session_id']:
                gap = (D.datetime.fromisoformat(r['ts']) - D.datetime.fromisoformat(prev['ts'])).total_seconds()
                if gap <= 3:
                    if prev['app'] != r['app']:
                        switches += 1
                    if prev['window_id'] and r['window_id'] and (prev['window_id'], prev['window_title']) != (r['window_id'], r['window_title']):
                        window_switches += 1
            prev = r
            if r['face'] == 1:
                face += sec
                centered += sec if r['centered'] == 1 else 0
            posture += sec if r['posture'] == 1 and r['trunk_lean'] is not None else 0
            idle += sec if r['idle'] >= 60 else 0
            keys += r['keys']
            clicks += r['clicks']
            scroll += r['scroll']
            moves += r['moves'] or 0
            mouse_distance += r['mouse_distance'] or 0
            blinks += r['blinks'] or 0
            if r['gaze_direction'] in gaze_directions:
                gaze_directions[r['gaze_direction']] += sec
                gaze_coverage += sec
                if r['gaze_direction'] != 'center':
                    if role == 'work':
                        gaze_away_during_work_sec += sec
                        if (r['keys'] or 0) == 0 and (r['clicks'] or 0) == 0:
                            low_input_gaze_away_sec += sec
                    elif role == 'distraction':
                        vision_distraction_sec += sec
            if r['posture'] is not None and r['trunk_lean'] is not None:
                pose_coverage += sec
                if r['posture'] == 0 and role == 'work':
                    posture_drop_during_work_sec += sec
            if r['head_yaw'] is not None:
                head_coverage += sec
        timeline = []
        axis_series = []
        width = max(1, (len(rows) + 89) // 90)
        elapsed_acc = 0.0
        for i in range(0, len(rows), width):
            chunk = rows[i:i + width]
            chunk_sec = sum(r['seconds'] for r in chunk)
            elapsed_acc += chunk_sec
            votes = {k: sum(r['seconds'] for r in chunk if r['category'] == k) for k in CATEGORIES}
            cat_winner = max(votes, key=votes.get)
            has_obj = any(r.get('object_detected') == 1 for r in chunk)
            work_sec = sum(r['seconds'] for r in chunk if r.get('role') == 'work')
            dist_sec = sum(r['seconds'] for r in chunk if r.get('role') == 'distraction')
            score_pt = round(100 * work_sec / max(1e-6, chunk_sec)) if work_sec or dist_sec else (80 if cat_winner in ('focus', 'study') else 20 if cat_winner == 'distraction' else 55)
            if has_obj:
                score_pt = max(0, score_pt - 35)
            timeline.append(dict(
                category=cat_winner, camera=any(r['face'] == 1 for r in chunk),
                centered=any(r['centered'] == 1 for r in chunk),
                gaze=any(r['gaze_direction'] == 'center' for r in chunk),
                gaze_valid=any(r['gaze_direction'] in gaze_directions for r in chunk),
                posture=any(r['posture'] == 1 and r['trunk_lean'] is not None for r in chunk),
                pose_valid=any(r['posture'] is not None and r['trunk_lean'] is not None for r in chunk),
                object_detected=has_obj,
                input=any(r['keys'] or r['clicks'] or r['scroll'] or r['moves'] for r in chunk),
                mouse=any(r['moves'] for r in chunk),
                window=chunk[0]['window_title'], app=chunk[0]['app'], ts=chunk[0]['ts'],
            ))
            axis_series.append(dict(
                ts=chunk[0]['ts'], minute=round(elapsed_acc / 60, 1), score=score_pt,
                category=cat_winner, app=chunk[0]['app'], window=chunk[0]['window_title'] or chunk[0]['app'],
                object_detected=has_obj,
            ))
        escape_patterns = []
        flow_streaks = []
        for idx, seg in enumerate(segments):
            if seg['role'] == 'work' and seg['seconds'] >= 120:
                flow_streaks.append(dict(app=seg['app'], title=seg['title'] or seg['app'], seconds=round(seg['seconds']), ts=seg['ts']))
            if seg['role'] == 'work' and 15 <= seg['seconds'] <= 900 and idx + 1 < len(segments):
                nxt = segments[idx + 1]
                if nxt['role'] == 'distraction' and nxt['seconds'] >= max(30, seg['seconds'] * 0.8):
                    escape_patterns.append(dict(
                        from_app=seg['app'], from_title=seg['title'] or seg['app'], from_seconds=round(seg['seconds']),
                        to_app=nxt['app'], to_title=nxt['title'] or nxt['app'], to_seconds=round(nxt['seconds']),
                        ts=nxt['ts'],
                    ))
        flow_streaks.sort(key=lambda x: -x['seconds'])
        escape_patterns.sort(key=lambda x: -x['to_seconds'])
        session_query = '''SELECT s.*, COALESCE(SUM(p.seconds),0) seconds FROM sessions s
          LEFT JOIN samples p ON p.session_id=s.id AND substr(p.ts,1,10)=?
          WHERE s.status!='cancelled' AND (substr(s.started,1,10)=? OR EXISTS(SELECT 1 FROM samples q WHERE q.session_id=s.id AND substr(q.ts,1,10)=?))'''
        session_params = [day, day, day]
        if session_id is not None:
            session_query += ' AND s.id=?'
            session_params.append(session_id)
        sessions = [dict(r) for r in self.db.execute(session_query + ' GROUP BY s.id ORDER BY s.id DESC', session_params)]
        multimodal_triggers = dict(
            gaze_away_work_seconds=round(gaze_away_during_work_sec, 1),
            low_input_gaze_away_seconds=round(low_input_gaze_away_sec, 1),
            posture_drop_work_seconds=round(posture_drop_during_work_sec, 1),
            vision_distraction_seconds=round(vision_distraction_sec, 1),
            object_seconds=round(object_seconds, 1),
            object_events=object_events,
            escape_count=len(escape_patterns),
        )
        sorted_apps = sorted(apps.values(), key=lambda a: -a['seconds'])
        mentor_st = self.mentor_stats()
        day_reflections = self.reflections_for_day(day)
        evolution = self.longitudinal_summary(days=14)
        autonomy = self.autonomy_profile(evo=evolution, ms=mentor_st)
        work_role_sec = sum(r['seconds'] for r in rows if r.get('role') == 'work')
        daily_narrative = self.build_daily_narrative(
            day=day,
            total=total,
            cats=cats,
            work_role_sec=work_role_sec,
            apps=sorted_apps,
            switches=window_switches or switches,
            practices_today=sum(1 for r_fb in mentor_st.get('today_rows', []) if r_fb.get('practice_completed')),
            reflections=day_reflections,
        )
        return dict(
            day=day, total=total, categories=cats,
            apps=sorted_apps,
            windows=sorted(windows.values(), key=lambda a: -a['seconds']),
            window_switches=window_switches, gaze_directions=gaze_directions,
            gaze_coverage=gaze_coverage, pose_coverage=pose_coverage, head_coverage=head_coverage,
            object_seconds=object_seconds, object_events=object_events, objects_breakdown=objects_breakdown,
            escape_patterns=escape_patterns[:5], flow_streaks=flow_streaks[:5], axis_series=axis_series,
            multimodal_triggers=multimodal_triggers,
            moves=moves, mouse_distance=mouse_distance, blinks=blinks,
            face=face, centered=centered, posture=posture, switches=switches,
            keys=keys, clicks=clicks, scroll=scroll, idle=idle, timeline=timeline, sessions=sessions,
            mentor_stats={k: v for k, v in mentor_st.items() if k != 'today_rows'},
            reflections=day_reflections,
            daily_narrative=daily_narrative,
            autonomy=autonomy,
            evolution=evolution,
        )

    def mentor_stats(self):
        today = D.date.today().isoformat()
        with self.lock:
            rows = [dict(r) for r in self.db.execute(
                'SELECT ts, protocol, trigger_key, rating, note, practice_completed, persona '
                'FROM intervention_feedback ORDER BY id DESC LIMIT 120'
            )]
        helpful = sum(1 for r in rows if r['rating'] == 'helpful')
        dismissed = sum(1 for r in rows if r['rating'] == 'dismiss')
        practices = sum(1 for r in rows if r['practice_completed'])
        rated = helpful + dismissed
        accuracy_pct = round(100 * helpful / rated) if rated else None
        # Auto-calibração: mais "não era bem isso" torna os alertas menos sensíveis (+minutos)
        sensitivity_offset = max(-10, min(20, (dismissed - helpful) * 3))
        recent_notes = [
            dict(ts=r['ts'], protocol=r['protocol'], note=r['note'], practice_completed=bool(r['practice_completed']))
            for r in rows if (r.get('note') or '').strip()
        ][:8]
        today_rows = [r for r in rows if str(r.get('ts') or '').startswith(today)]
        return dict(
            total=len(rows),
            helpful=helpful,
            dismissed=dismissed,
            practices_done=practices,
            accuracy_pct=accuracy_pct,
            sensitivity_offset=sensitivity_offset,
            recent_notes=recent_notes,
            today_rows=today_rows,
        )

    def reflections_for_day(self, day=None):
        day = day or D.date.today().isoformat()
        with self.lock:
            return [
                dict(r) for r in self.db.execute(
                    'SELECT id, ts, day, session_id, mood, text FROM reflections WHERE day=? ORDER BY id DESC LIMIT 12',
                    (day,),
                )
            ]

    def record_reflection(self, data):
        text = clean_monitor_text((data or {}).get('text', ''))[:400]
        if not text:
            raise ValueError('Escreva uma breve reflexão antes de salvar.')
        mood = str((data or {}).get('mood', 'flow')).strip().lower()
        if mood not in ('flow', 'stuck', 'tired', 'calm'):
            mood = 'flow'
        day = str((data or {}).get('day') or D.date.today().isoformat())[:10]
        try:
            D.date.fromisoformat(day)
        except ValueError:
            day = D.date.today().isoformat()
        session_id = (data or {}).get('session_id', self.active)
        with self.lock:
            self.db.execute(
                'INSERT INTO reflections(ts, day, session_id, mood, text) VALUES(?,?,?,?,?)',
                (self.now(), day, session_id, mood, text),
            )
            self.db.commit()
            self.report_cache = None
            return dict(
                ok=True,
                reflections=self.reflections_for_day(day),
                autonomy=self.autonomy_profile(),
            )

    def longitudinal_summary(self, days=14):
        days = max(3, min(30, int(days or 14)))
        cutoff = (D.date.today() - D.timedelta(days=days - 1)).isoformat()
        with self.lock:
            rows = [dict(r) for r in self.db.execute(
                'SELECT substr(ts,1,10) AS day, session_id, ts, seconds, app, window_title, window_key '
                'FROM samples WHERE substr(ts,1,10)>=? ORDER BY id',
                (cutoff,),
            )]
            category_map = dict(self.db.execute('SELECT app,category FROM categories'))
            window_category_map = dict(self.db.execute('SELECT window_key,category FROM window_categories'))
            fb_counts = dict(self.db.execute(
                'SELECT substr(ts,1,10) AS day, SUM(practice_completed) FROM intervention_feedback '
                'WHERE substr(ts,1,10)>=? GROUP BY substr(ts,1,10)',
                (cutoff,),
            ))
            ref_counts = dict(self.db.execute(
                'SELECT day, COUNT(*) FROM reflections WHERE day>=? GROUP BY day',
                (cutoff,),
            ))
        per_day = {}
        prev_by_day = {}
        for r in rows:
            d = r['day']
            entry = per_day.setdefault(d, dict(day=d, total_sec=0.0, work_sec=0.0, dist_sec=0.0, switches=0))
            sec = float(r['seconds'] or 0.0)
            entry['total_sec'] += sec
            cat = window_category_map.get(r['window_key'], category_map.get(r['app'], 'neutral'))
            role = infer_behavioral_role(r['app'], r.get('window_title', ''), cat)
            if role == 'work' or cat in ('focus', 'study'):
                entry['work_sec'] += sec
            elif role == 'distraction' or cat == 'distraction':
                entry['dist_sec'] += sec
            prev = prev_by_day.get(d)
            if prev and prev['session_id'] == r['session_id'] and prev['app'] != r['app']:
                entry['switches'] += 1
            prev_by_day[d] = r
        series = []
        for d in sorted(per_day.keys()):
            e = per_day[d]
            total_min = round(e['total_sec'] / 60.0, 1)
            focus_pct = round(100.0 * e['work_sec'] / max(1e-6, e['total_sec'])) if e['total_sec'] > 0 else 0
            sw_per_min = round(e['switches'] / max(1.0, e['total_sec'] / 60.0), 2)
            series.append(dict(
                day=d,
                total_min=total_min,
                focus_pct=focus_pct,
                switches_per_min=sw_per_min,
                practices=int(fb_counts.get(d) or 0),
                reflections=int(ref_counts.get(d) or 0),
            ))
        total_practices = sum(int(v or 0) for v in fb_counts.values())
        total_reflections = sum(int(v or 0) for v in ref_counts.values())
        if len(series) >= 2:
            mid = max(1, len(series) // 2)
            early = series[:mid]
            recent = series[mid:]
            early_focus = sum(x['focus_pct'] for x in early) / len(early)
            recent_focus = sum(x['focus_pct'] for x in recent) / len(recent)
            early_sw = sum(x['switches_per_min'] for x in early) / len(early)
            recent_sw = sum(x['switches_per_min'] for x in recent) / len(recent)
            focus_delta = round(recent_focus - early_focus)
            sw_delta = round(recent_sw - early_sw, 2)
            trend = 'improving' if (focus_delta >= 4 or sw_delta <= -0.25) else ('attention' if focus_delta <= -6 else 'steady')
            if focus_delta > 0:
                headline = f'Foco subiu +{focus_delta}% nos dias recentes ({len(series)} dias acompanhados).'
            elif sw_delta < 0:
                headline = f'Trocas de janela caíram {abs(sw_delta):.1f}/min nos dias recentes ({len(series)} dias).'
            else:
                headline = f'Ritmo consistente ao longo de {len(series)} dias monitorados.'
            comparison = dict(
                days_tracked=len(series),
                focus_delta_pct=focus_delta,
                switches_delta=sw_delta,
                recent_focus_pct=round(recent_focus),
                total_practices=total_practices,
                total_reflections=total_reflections,
                trend=trend,
                headline=headline,
            )
        else:
            comparison = dict(
                days_tracked=len(series),
                focus_delta_pct=None,
                switches_delta=None,
                recent_focus_pct=series[0]['focus_pct'] if series else None,
                total_practices=total_practices,
                total_reflections=total_reflections,
                trend='baseline',
                headline='Dia 1 de linha de base — use em mais 1 dia para comparar sua evolução longitudinal.',
            )
        return dict(days=series, comparison=comparison)

    def autonomy_profile(self, evo=None, ms=None):
        evo = evo if evo is not None else self.longitudinal_summary(days=14)
        ms = ms if ms is not None else self.mentor_stats()
        comp = evo['comparison']
        days_tracked = comp['days_tracked']
        practices = ms['practices_done']
        reflections = comp['total_reflections']
        focus_pct = comp['recent_focus_pct'] or 0
        avg_sw = (
            sum(d['switches_per_min'] for d in evo['days'][-5:]) / len(evo['days'][-5:])
            if evo['days'] else 0.0
        )
        if days_tracked == 0 and practices == 0 and reflections == 0:
            score = 0
        else:
            focus_pts = min(40, round(focus_pct * 0.4))
            switch_pts = 20 if avg_sw <= 1.2 else (12 if avg_sw <= 2.4 else 5) if days_tracked else 0
            practice_pts = min(24, practices * 8)
            reflect_pts = min(12, reflections * 4)
            habit_pts = min(10, days_tracked * 2)
            score = max(12, min(100, focus_pts + switch_pts + practice_pts + reflect_pts + habit_pts))
        if score >= 70 and (practices >= 3 or days_tracked >= 3):
            stage, level, bonus = 'autonomous', 'Autonomia Crescente (Fading)', 12
            summary = 'Andaime reduzido automaticamente: o Compasso intervém menos porque seus hábitos estão consistentes.'
        elif score >= 40 or practices >= 1 or reflections >= 1:
            stage, level, bonus = 'calibrating', 'Em Calibração', 5
            summary = 'Andaime moderado: micro-práticas sob medida enquanto o Compasso valida seu ritmo.'
        else:
            stage, level, bonus = 'guided', 'Guia Ativo', 0
            summary = 'Acompanhamento próximo nos primeiros blocos para construir autonomia de estudo.'
        return dict(
            score=score,
            stage=stage,
            level=level,
            fading_bonus_min=bonus,
            days_tracked=days_tracked,
            practices_done=practices,
            reflections_count=reflections,
            summary=summary,
        )

    @staticmethod
    def build_daily_narrative(day, total, cats, work_role_sec, apps, switches, practices_today, reflections):
        if not total or total < 30:
            if reflections:
                return f'Reflexão registrada hoje: "{reflections[0]["text"]}". Continue seu bloco para construir a narrativa do dia.'
            return 'Ainda nos primeiros instantes do dia — use o computador normalmente para gerar sua narrativa automática de estudo.'
        mins = max(1, round(total / 60))
        explicit_focus = float((cats or {}).get('focus', 0)) + float((cats or {}).get('study', 0))
        effective_focus = max(explicit_focus, float(work_role_sec or 0))
        focus_pct = min(100, round(100 * effective_focus / max(1e-6, total)))
        top_non_self = next((a['app'] for a in (apps or []) if a.get('app') and a['app'].lower() != 'compasso'), '')
        parts = [f'Hoje você registrou {mins} min com ~{focus_pct}% de foco útil']
        if top_non_self:
            parts[0] += f', concentrado principalmente em {top_non_self}.'
        else:
            parts[0] += '.'
        if practices_today > 0:
            parts.append(f'Você concluiu {practices_today} micro-prática(s) científica(s) de reeducação.')
        elif switches >= 20:
            parts.append(f'Foram {switches} alternâncias de janela — um bloco de 15 min com Estacionamento de Pensamentos ajuda a recuperar fluidez.')
        else:
            parts.append('Seu ritmo de alternância entre janelas permaneceu controlado.')
        if reflections:
            parts.append(f'Sua última anotação: "{reflections[0]["text"]}".')
        return ' '.join(parts)

    def record_mentor_feedback(self, data):
        protocol = str((data or {}).get('protocol', '')).strip()[:40]
        if protocol not in ('fatigue', 'fragmentation', 'stuck', 'recall', 'general'):
            raise ValueError('Protocolo científico inválido.')
        rating = str((data or {}).get('rating', '')).strip()[:20]
        if rating not in ('helpful', 'dismiss', 'practice'):
            raise ValueError('Avaliação inválida.')
        trigger_key = str((data or {}).get('trigger_key', protocol)).strip()[:60]
        note = clean_monitor_text((data or {}).get('note', ''))[:400]
        practice_completed = 1 if (data or {}).get('practice_completed') or rating == 'practice' else 0
        persona = clean_monitor_text((data or {}).get('persona', ''))[:60]
        with self.lock:
            self.db.execute(
                'INSERT INTO intervention_feedback(ts, protocol, trigger_key, rating, note, practice_completed, persona) '
                'VALUES(?,?,?,?,?,?,?)',
                (self.now(), protocol, trigger_key, rating, note, practice_completed, persona),
            )
            self.db.commit()
            self.report_cache = None
            ms = self.mentor_stats()
            return dict(
                ok=True,
                mentor_stats={k: v for k, v in ms.items() if k != 'today_rows'},
                autonomy=self.autonomy_profile(),
            )

    def state(self):
        with self.lock:
            active = dict(self.db.execute('SELECT * FROM sessions WHERE id=?', (self.active,)).fetchone()) if self.active else None
            elapsed = self.db.execute('SELECT COALESCE(SUM(seconds),0) FROM samples WHERE session_id=?', (self.active,)).fetchone()[0]
            today = D.date.today().isoformat()
            now = time.monotonic()
            if self.report_cache is None or self.report_cache[1] != today or now - self.report_cache[0] > 5:
                self.report_cache = (now, today, self.report())
            live_cat = self.live_category()
            ctx_role, ctx_label = classify_window_context(self.live.get('app', ''), self.live.get('window_title', ''), live_cat)
            smart_pause = detect_smart_pause(self.live.get('app', ''), self.live.get('window_title', ''))
            ms = self.mentor_stats()
            return dict(
                version='4.2.0', platform=get_platform_id(), os_label=get_os_label(),
                system_user=get_system_user_name(),
                token=self.token, active=active, paused=self.paused, elapsed=elapsed, live=self.live,
                category=live_cat, context_hint=dict(role=ctx_role, label=ctx_label), smart_pause=smart_pause,
                camera={k: v for k, v in self.camera.items() if k != 'received'},
                vision_daemon=self.vision_daemon_status(),
                coaching=self.coaching, mentor_stats={k: v for k, v in ms.items() if k != 'today_rows'},
                pending_intervention=self.bg_mentor.get('pending'),
                pilot_feedback=self.pilot_feedback_status(),
                autonomy=self.report_cache[2].get('autonomy'),
                window_mode=_WINDOW_STATE['mode'], window_maximized=_WINDOW_STATE['maximized'], tray_notify=_WINDOW_STATE['tray_notify'],
                startup=startup_enabled(), report=self.report_cache[2], context=self.context.status(),
            )

    def resume_maintenance(self, checkpoint):
        with self.lock:
            age = time.time() - float(checkpoint.get('created', 0))
            row = self.db.execute('SELECT * FROM sessions WHERE id=?', (int(checkpoint['session_id']),)).fetchone()
            if not row or not 0 <= age < 600 or row['started'] != checkpoint.get('started'):
                raise ValueError('Checkpoint de atualização inválido ou expirado.')
            self.db.execute("UPDATE sessions SET ended=NULL,status='active' WHERE id=?", (row['id'],))
            self.db.commit()
            self.active = row['id']
            self.paused = bool(checkpoint.get('paused', True))
            self.last = time.monotonic()
            self.context.on_start(self.context.validate_options({}))
            self.report_cache = None

    def action(self, action, data):
        with self.lock:
            if action == 'start':
                if self.active:
                    raise ValueError('Já há uma sessão em andamento')
                goal = int(data.get('goal', 50))
                if not 0 <= goal <= 1440:
                    raise ValueError('Escolha de 1 a 1440 minutos, ou 0 para acompanhamento contínuo.')
                project = str(data.get('project', 'Foco Geral')).strip()[:100] or 'Foco Geral'
                options = self.context.validate_options(data)
                if options['guard_enabled'] and time.monotonic() - self.context.extension_seen >= 25:
                    raise ValueError('Conecte a extensão no navegador que você usa antes de iniciar o foco protegido, ou desmarque a proteção para uma sessão sem bloqueio.')
                objective = str(data.get('objective', '')).strip()[:1500] or project
                cur = self.db.execute(
                    "INSERT INTO sessions(started,project,goal,status,objective,options) VALUES(?,?,?,'active',?,?)",
                    (self.now(), project, goal, objective, json.dumps(options)),
                )
                self.active, self.paused = cur.lastrowid, False
                self.coaching = None
                self.streak = dict(role='neutral', app='', title='', seconds=0.0, last_work_app='', last_work_title='', last_work_seconds=0.0, object_seconds=0.0)
                self.context.on_start(options)
                self.last = time.monotonic()
                self.previous = self.monitor.snapshot()
            elif action == 'pause':
                if not self.active:
                    raise ValueError('Inicie uma sessão')
                self.paused = not self.paused
                self.camera = {}
                self.last = time.monotonic()
            elif action == 'finish':
                if self.active:
                    self.db.execute("UPDATE sessions SET ended=?,status='completed' WHERE id=?", (self.now(), self.active))
                self.active, self.paused, self.camera, self.coaching = None, False, {}, None
            elif action == 'cancel':
                if self.active:
                    session_id = self.active
                    self.context.cancel_session(session_id)
                    self.db.execute('DELETE FROM samples WHERE session_id=?', (session_id,))
                    self.db.execute("UPDATE sessions SET ended=?,status='cancelled',project='',objective='',options='{}' WHERE id=?", (self.now(), session_id))
                self.active, self.paused, self.camera, self.coaching = None, False, {}, None
                self.last = time.monotonic()
            elif action == 'classify':
                category = data.get('category')
                if category not in CATEGORIES:
                    raise ValueError('Categoria inválida')
                app = str(data.get('app', self.live['app']))[:300]
                if data.get('scope') == 'window':
                    title = str(data.get('title', self.live.get('window_title', '')))[:512]
                    self.db.execute('INSERT OR REPLACE INTO window_categories VALUES(?,?)', (window_key(app, title), category))
                else:
                    self.db.execute('INSERT OR REPLACE INTO categories VALUES(?,?)', (app, category))
            elif action == 'camera':
                if not self.active or self.paused:
                    return {}
                camera = {k: (None if data.get(k) is None else int(bool(data[k]))) for k in ('face', 'centered', 'posture', 'object_detected')}
                direction = data.get('gaze_direction')
                if direction is not None and direction not in ('center', 'left', 'right', 'up', 'down'):
                    raise ValueError('Direção do olhar inválida')
                obj_label = data.get('object_label')
                if obj_label is not None and obj_label not in ('celular', 'objeto_mao'):
                    raise ValueError('Rótulo de objeto inválido')
                camera.update({k: number(data, k) for k in ('head_yaw', 'head_pitch', 'head_roll', 'shoulder_tilt', 'trunk_lean', 'hip_tilt', 'elbow_left', 'elbow_right', 'knee_left', 'knee_right')})
                camera.update({k: number(data, k, -2, 2) for k in ('gaze_x', 'gaze_y')})
                camera['pose_points'] = number(data, 'pose_points', 0, 33)
                camera['gaze_direction'] = direction
                camera['object_label'] = obj_label if camera.get('object_detected') else None
                if not camera['face']:
                    for k in ('centered', 'head_yaw', 'head_pitch', 'head_roll', 'gaze_direction', 'gaze_x', 'gaze_y'):
                        camera[k] = None
                elif camera['gaze_x'] is None or camera['gaze_y'] is None:
                    camera['gaze_direction'] = None
                camera.update(received=time.monotonic(), blinks=min(10, max(0, int(data.get('blinks', 0)))) + self.camera.get('blinks', 0))
                self.camera = camera
            elif action == 'camera_off':
                self.camera = {}
            elif action == 'coaching_dismiss':
                self.coaching = None
            elif action == 'coaching_step':
                self.coaching = None
                if self.active:
                    new_goal = max(10, int(data.get('minutes', 15)))
                    self.db.execute('UPDATE sessions SET goal=? WHERE id=?', (new_goal, self.active))
            elif action == 'startup':
                set_startup(bool(data.get('enabled')))
            elif action == 'capture_now':
                self.context.request_capture(delay=5)
            elif action == 'capture_delete':
                self.context.delete_capture(str(data.get('id', '')))
            elif action == 'context_stop':
                self.context.options['capture_enabled'] = False
                self.context.options['allow_ai_upload'] = False
                self.context.message = 'Capturas e novos envios à IA desligados. Um envio já iniciado pode terminar.'
            elif action == 'analyze_captures':
                self.context.request_analysis(data.get('ids'), bool(data.get('consent', False)), provider=data.get('provider', 'local'), local_model=data.get('local_model', 'gemma3:4b'))
            else:
                raise ValueError('Ação desconhecida')
            self.db.commit()
            if action in ('start', 'pause', 'finish', 'cancel', 'classify'):
                self.report_cache = None
            return dict(ok=True)


def startup_enabled():
    return _platform_startup_enabled()


def set_startup(enabled):
    return _platform_set_startup(enabled, ROOT, frozen=FROZEN)


def open_window(startup=False):
    url = f'http://127.0.0.1:{PORT}/?panel=1&v=4.2.0' if not startup else f'http://127.0.0.1:{PORT}/?v=4.2.0&startup=1'
    open_app_window(url, DATA_ROOT)


def open_default_browser_extension_setup():
    setup_url = f'http://127.0.0.1:{PORT}/?v=4.2.0&install_extension=1'
    webbrowser.open(setup_url)
    open_folder(EXTENSION_ROOT)
    return {'ok': True, 'extension_path': str(EXTENSION_ROOT), 'setup_url': setup_url}


def open_minimalist_website():
    site_url = f'http://127.0.0.1:{PORT}/site.html?v=4.2.0'
    webbrowser.open(site_url)
    return {'ok': True, 'url': site_url}


def launch_protected_browser_one_click():
    site_url = f'http://127.0.0.1:{PORT}/site.html?v=4.2.0#protegido'
    return launch_protected_browser(EXTENSION_ROOT, site_url)


_WINDOW_STATE = {
    'mode': 'normal', 'maximized': False, 'pinned': False,
    'normal_rect': (120, 50, 960, 820), 'rgn_cache': {},
    'tray_notify': False, 'hidden_to_tray': False,
    'host_hwnd': 0, 'edge_hwnd': 0, 'parented_hwnd': 0,
    'host_ready': threading.Event(), 'host_started': False, 'last_sync': None,
}


def _ensure_host_window():
    if os.name != 'nt' or W is None:
        return 0
    if _WINDOW_STATE['host_hwnd'] and C.WinDLL('user32').IsWindow(_WINDOW_STATE['host_hwnd']):
        return _WINDOW_STATE['host_hwnd']
    if not _WINDOW_STATE['host_started']:
        _WINDOW_STATE['host_started'] = True

        def _pump():
            u = C.WinDLL('user32')
            g = C.WinDLL('gdi32')
            k = C.WinDLL('kernel32')
            WNDPROC = C.WINFUNCTYPE(C.c_ssize_t, W.HWND, W.UINT, W.WPARAM, W.LPARAM)
            u.DefWindowProcW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
            u.DefWindowProcW.restype = C.c_ssize_t

            def wnd_proc(hwnd, msg, wparam, lparam):
                if msg == 0x0010 or (msg == 0x0112 and (wparam & 0xFFF0) == 0xF020):
                    _WINDOW_STATE['hidden_to_tray'] = True
                    _WINDOW_STATE['tray_notify'] = True
                    u.ShowWindow(hwnd, 0)
                    return 0
                return u.DefWindowProcW(hwnd, msg, wparam, lparam)

            _WINDOW_STATE['_wnd_proc_ref'] = WNDPROC(wnd_proc)

            class WNDCLASSEXW(C.Structure):
                _fields_ = [
                    ('cbSize', W.UINT), ('style', W.UINT), ('lpfnWndProc', WNDPROC),
                    ('cbClsExtra', C.c_int), ('cbWndExtra', C.c_int), ('hInstance', W.HINSTANCE),
                    ('hIcon', W.HANDLE), ('hCursor', W.HANDLE), ('hbrBackground', W.HANDLE),
                    ('lpszMenuName', W.LPCWSTR), ('lpszClassName', W.LPCWSTR), ('hIconSm', W.HANDLE),
                ]

            hinst = k.GetModuleHandleW(None)
            brush = g.CreateSolidBrush(0x001E0E12)
            wc = WNDCLASSEXW(C.sizeof(WNDCLASSEXW), 0, _WINDOW_STATE['_wnd_proc_ref'], 0, 0, hinst, None, None, brush, None, 'CompassoHostWindow', None)
            u.RegisterClassExW(C.byref(wc))
            nx, ny, nw, nh = _WINDOW_STATE['normal_rect']
            hwnd = u.CreateWindowExW(0x00040000, 'CompassoHostWindow', 'Compasso', 0x86000000, nx, ny, nw, nh, None, None, hinst, None)
            try:
                dwm = C.WinDLL('dwmapi')
                dwm.DwmSetWindowAttribute(hwnd, 33, C.byref(C.c_int(2)), 4)
            except Exception:
                pass
            _WINDOW_STATE['host_hwnd'] = int(hwnd or 0)
            _WINDOW_STATE['host_ready'].set()
            msg = W.MSG()
            while u.GetMessageW(C.byref(msg), None, 0, 0) > 0:
                u.TranslateMessage(C.byref(msg))
                u.DispatchMessageW(C.byref(msg))

        threading.Thread(target=_pump, daemon=True).start()
    _WINDOW_STATE['host_ready'].wait(timeout=2.0)
    return _WINDOW_STATE['host_hwnd']


def _sync_embedded_edge(u, host_hwnd, edge_hwnd, force=False):
    if os.name != 'nt' or W is None or not host_hwnd or not edge_hwnd or not u.IsWindow(edge_hwnd):
        return
    if _WINDOW_STATE.get('hidden_to_tray'):
        return
    if u.IsIconic(edge_hwnd) or u.IsIconic(host_hwnd):
        _WINDOW_STATE['hidden_to_tray'] = True
        _WINDOW_STATE['tray_notify'] = True
        u.ShowWindow(host_hwnd, 0)
        u.ShowWindow(edge_hwnd, 9)
        return
    h_rect = W.RECT()
    if not u.GetWindowRect(host_hwnd, C.byref(h_rect)):
        return
    hw = max(120, h_rect.right - h_rect.left)
    hh = max(120, h_rect.bottom - h_rect.top)
    x1, y1 = 8, 31
    if _WINDOW_STATE.get('parented_hwnd') != int(edge_hwnd):
        _WINDOW_STATE['parented_hwnd'] = int(edge_hwnd)
        u.SetWindowRgn(edge_hwnd, 0, True)
        u.SetParent(edge_hwnd, host_hwnd)
        u.ShowWindow(host_hwnd, 5)
        u.SetForegroundWindow(edge_hwnd)
        force = True
    sig = (int(host_hwnd), int(edge_hwnd), hw, hh, _WINDOW_STATE['maximized'], _WINDOW_STATE['mode'])
    if force or _WINDOW_STATE.get('last_sync') != sig:
        try:
            dwm = C.WinDLL('dwmapi')
            corner = 1 if _WINDOW_STATE['maximized'] else 2
            dwm.DwmSetWindowAttribute(host_hwnd, 33, C.byref(C.c_int(corner)), 4)
        except Exception:
            pass
        u.SetWindowPos(edge_hwnd, W.HWND(0), -x1, -y1, hw + x1 + 8, hh + y1 + 8, 0x0014)
        _WINDOW_STATE['last_sync'] = sig


def sync_window_frame():
    if os.name != 'nt' or W is None:
        return
    u = C.WinDLL('user32')
    eh = _WINDOW_STATE.get('edge_hwnd') or 0
    hh = _WINDOW_STATE.get('host_hwnd') or 0
    if eh and not u.IsWindow(eh):
        _WINDOW_STATE['edge_hwnd'] = 0
        _WINDOW_STATE['parented_hwnd'] = 0
        _WINDOW_STATE['last_sync'] = None
        if hh and u.IsWindow(hh):
            u.ShowWindow(hh, 0)
        eh = 0
    if _WINDOW_STATE.get('hidden_to_tray'):
        return
    if not eh:
        callback = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)

        def visit(hwnd, _):
            if u.IsWindowVisible(hwnd):
                cls = C.create_unicode_buffer(256)
                u.GetClassNameW(hwnd, cls, 256)
                if cls.value == 'Chrome_WidgetWin_1':
                    title = C.create_unicode_buffer(1024)
                    u.GetWindowTextW(hwnd, title, 1024)
                    if title.value == 'Compasso' or title.value.startswith('Compasso •'):
                        _WINDOW_STATE['edge_hwnd'] = int(hwnd)
            return True

        u.EnumWindows(callback(visit), 0)
        eh = _WINDOW_STATE.get('edge_hwnd') or 0
    if eh:
        hh = _ensure_host_window()
        _sync_embedded_edge(u, hh, eh)


def window_action(action, data=None):
    if os.name != 'nt' or W is None:
        if action == 'widget_on':
            _WINDOW_STATE['mode'] = 'widget'
        elif action in ('widget_off', 'restore'):
            _WINDOW_STATE['mode'] = 'normal'
        elif action == 'pin':
            _WINDOW_STATE['pinned'] = True
        elif action == 'unpin':
            _WINDOW_STATE['pinned'] = False
        return {'ok': True, 'mode': _WINDOW_STATE['mode'], 'maximized': _WINDOW_STATE['maximized']}
    u = C.WinDLL('user32')
    u.ShowWindow.argtypes = [W.HWND, C.c_int]
    u.SetForegroundWindow.argtypes = [W.HWND]
    u.SetWindowPos.argtypes = [W.HWND, W.HWND, C.c_int, C.c_int, C.c_int, C.c_int, W.UINT]
    if action in ('restore', 'widget_on', 'widget_off'):
        _WINDOW_STATE['hidden_to_tray'] = False
    sync_window_frame()
    hh = _WINDOW_STATE.get('host_hwnd') or 0
    eh = _WINDOW_STATE.get('edge_hwnd') or 0
    target = hh if (hh and eh and u.IsWindow(eh)) else 0
    if not target:
        if action in ('restore', 'widget_on', 'widget_off'):
            open_window()
        return {'ok': True, 'mode': _WINDOW_STATE['mode'], 'maximized': _WINDOW_STATE['maximized']}
    rect = W.RECT()
    u.GetWindowRect(target, C.byref(rect))
    work = W.RECT()
    u.SystemParametersInfoW(0x0030, 0, C.byref(work), 0)
    if work.right <= work.left:
        work.left, work.top, work.right, work.bottom = 0, 0, 1920, 1040
    if action == 'minimize':
        _WINDOW_STATE['hidden_to_tray'] = True
        _WINDOW_STATE['tray_notify'] = True
        u.ShowWindow(target, 0)
    elif action == 'restore':
        _WINDOW_STATE['hidden_to_tray'] = False
        u.ShowWindow(target, 5)
        _sync_embedded_edge(u, hh, eh, force=True)
        u.SetForegroundWindow(eh)
    elif action == 'maximize':
        _WINDOW_STATE['maximized'] = not _WINDOW_STATE['maximized']
        if _WINDOW_STATE['maximized']:
            if _WINDOW_STATE['mode'] == 'normal':
                _WINDOW_STATE['normal_rect'] = (rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
            u.SetWindowPos(target, W.HWND(0), work.left, work.top, work.right - work.left, work.bottom - work.top, 0x0014)
        else:
            nx, ny, nw, nh = _WINDOW_STATE['normal_rect']
            u.SetWindowPos(target, W.HWND(0), nx, ny, nw, nh, 0x0014)
        _sync_embedded_edge(u, hh, eh, force=True)
    elif action == 'widget_on':
        _WINDOW_STATE['hidden_to_tray'] = False
        if _WINDOW_STATE['mode'] == 'normal' and not _WINDOW_STATE['maximized'] and (rect.right - rect.left) > 400:
            _WINDOW_STATE['normal_rect'] = (rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
        _WINDOW_STATE['mode'] = 'widget'
        _WINDOW_STATE['maximized'] = False
        u.ShowWindow(target, 5)
        ww, wh = 296, 376
        wx = max(16, work.right - ww - 16)
        wy = work.top + 16
        u.SetWindowPos(target, W.HWND(-1), wx, wy, ww, wh, 0x0040)
        _sync_embedded_edge(u, hh, eh, force=True)
        u.SetForegroundWindow(eh)
    elif action == 'widget_off':
        _WINDOW_STATE['hidden_to_tray'] = False
        _WINDOW_STATE['mode'] = 'normal'
        _WINDOW_STATE['maximized'] = False
        u.ShowWindow(target, 5)
        nx, ny, nw, nh = _WINDOW_STATE['normal_rect']
        z_hwnd = W.HWND(-1 if _WINDOW_STATE['pinned'] else -2)
        u.SetWindowPos(target, z_hwnd, nx, ny, nw, nh, 0x0040)
        _sync_embedded_edge(u, hh, eh, force=True)
        u.SetForegroundWindow(eh)
    elif action == 'window_move':
        dx = int((data or {}).get('dx', 0))
        dy = int((data or {}).get('dy', 0))
        if (dx or dy) and not _WINDOW_STATE['maximized']:
            nx, ny = rect.left + dx, rect.top + dy
            u.SetWindowPos(target, W.HWND(0), nx, ny, 0, 0, 0x0015)
            if _WINDOW_STATE['mode'] == 'normal':
                _WINDOW_STATE['normal_rect'] = (nx, ny, rect.right - rect.left, rect.bottom - rect.top)
    elif action in ('pin', 'unpin'):
        _WINDOW_STATE['pinned'] = (action == 'pin')
        u.SetWindowPos(target, W.HWND(-1 if action == 'pin' else -2), 0, 0, 0, 0, 0x13)
    return {'ok': True, 'mode': _WINDOW_STATE['mode'], 'maximized': _WINDOW_STATE['maximized']}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        if not self.path.startswith('/api/'):
            self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def valid_host(self):
        return self.headers.get('Host') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    def respond(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.valid_host() and self.path == '/api/extension/policy' and self.extension_origin():
            self.send_response(204)
            self.extension_headers()
            self.end_headers()
        else:
            self.respond({'error': 'Origem inválida'}, 403)

    def extension_origin(self):
        import re
        origin = self.headers.get('Origin') or 'chrome-extension://' + self.headers.get('X-Compasso-Extension', '')
        return bool(re.fullmatch(r'chrome-extension://[a-p]{32}', origin))

    def extension_headers(self):
        origin = self.headers.get('Origin') or 'chrome-extension://' + self.headers.get('X-Compasso-Extension', '')
        self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'X-Compasso-Extension')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Vary', 'Origin')

    def do_GET(self):
        if not self.valid_host():
            return self.respond({'error': 'Host inválido'}, 403)
        if self.path == '/api/extension/policy':
            if not self.extension_origin():
                return self.respond({'error': 'Disponível apenas à extensão do navegador'}, 403)
            body = json.dumps(self.server.store.context.policy()).encode()
            self.send_response(200)
            self.extension_headers()
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path.startswith('/api/capture/'):
            try:
                file = self.server.store.context.image_path(self.path.removeprefix('/api/capture/'))
                body = file.read_bytes()
                self.send_response(200)
                self.send_header('Content-Type', 'image/png')
                self.send_header('Content-Length', str(len(body)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(body)
            except (ValueError, OSError):
                self.respond({'error': 'Imagem indisponível'}, 404)
            return
        if self.path == '/api/state':
            return self.respond(self.server.store.state())
        if self.path.startswith('/api/vision_frame'):
            jpeg, seq = self.server.store.vision_get_frame()
            if not jpeg:
                self.send_response(204)
                self.send_header('Cache-Control', 'no-store')
                self.send_header('X-Compasso-Frame-Seq', str(seq))
                self.end_headers()
                return
            self.send_response(200)
            self.send_header('Content-Type', 'image/jpeg')
            self.send_header('Content-Length', str(len(jpeg)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Compasso-Frame-Seq', str(seq))
            self.end_headers()
            self.wfile.write(jpeg)
            return
        if self.path == '/api/widget_ping':
            w = getattr(self.server, 'desktop_widget', None)
            if w is not None:
                w.request_command('pulse_widget')
            return self.respond({'ok': True, 'widget': bool(w)})
        if self.path.startswith('/api/evolution'):
            from urllib.parse import urlparse, parse_qs
            days_q = parse_qs(urlparse(self.path).query).get('days', ['14'])[0]
            try:
                days = int(days_q)
            except ValueError:
                days = 14
            with self.server.store.lock:
                return self.respond(dict(
                    evolution=self.server.store.longitudinal_summary(days=days),
                    autonomy=self.server.store.autonomy_profile(),
                ))
        if self.path == '/api/pilot_export':
            body = json.dumps(self.server.store.pilot_export_payload(), ensure_ascii=False, indent=2).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Disposition', 'attachment; filename="compasso-piloto-feedback.json"')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path == '/api/backup':
            with self.server.store.lock:
                return self.respond({
                    'format': 'compasso-backup-v1', 'exported': Store.now(),
                    **{
                        table: [dict(r) for r in self.server.store.db.execute('SELECT * FROM ' + table)]
                        for table in ('sessions', 'samples', 'categories', 'window_categories', 'settings', 'captures', 'analyses', 'intervention_feedback', 'reflections', 'alert_feedback', 'pilot_survey')
                    },
                })
        if self.path.startswith('/api/samples?'):
            from urllib.parse import urlparse, parse_qs
            day = parse_qs(urlparse(self.path).query).get('day', [D.date.today().isoformat()])[0]
            try:
                D.date.fromisoformat(day)
                with self.server.store.lock:
                    return self.respond([
                        dict(r) for r in self.server.store.db.execute(
                            'SELECT * FROM samples WHERE substr(ts,1,10)=? ORDER BY id', (day,)
                        )
                    ])
            except ValueError:
                return self.respond({'error': 'Data inválida'}, 400)
        if self.path.startswith('/api/report'):
            from urllib.parse import urlparse, parse_qs
            day = parse_qs(urlparse(self.path).query).get('day', [None])[0]
            try:
                with self.server.store.lock:
                    return self.respond(self.server.store.report(day))
            except ValueError as e:
                return self.respond({'error': str(e)}, 400)
        return super().do_GET()

    def do_POST(self):
        origin = self.headers.get('Origin')
        if not self.valid_host() or (origin and origin not in (f'http://127.0.0.1:{PORT}', f'http://localhost:{PORT}')):
            return self.respond({'error': 'Origem inválida'}, 403)
        if self.headers.get('X-Compasso-Token') != self.server.store.token:
            return self.respond({'error': 'Token inválido'}, 403)
        try:
            action = self.path.removeprefix('/api/')
            size = int(self.headers.get('Content-Length', 0))
            if action == 'vision_frame':
                if not 0 < size <= 262144:
                    raise ValueError('Quadro de prévia fora do limite')
                raw_jpeg = self.rfile.read(size)
                return self.respond(self.server.store.vision_store_frame(raw_jpeg))
            if not 0 <= size <= 32768:
                raise ValueError('Pedido muito grande')
            data = json.loads(self.rfile.read(size) or b'{}')
            if action in ('pin', 'unpin', 'minimize', 'restore', 'maximize', 'widget_on', 'widget_off', 'window_move'):
                result = window_action(action, data) or {'ok': True}
            elif action == 'vision_worker_ping':
                result = self.server.store.vision_worker_ping(data)
            elif action == 'vision_control':
                result = self.server.store.vision_control(data)
            elif action == 'vision_calibration':
                result = self.server.store.vision_set_calibration(data)
            elif action == 'tray_ack':
                _WINDOW_STATE['tray_notify'] = False
                result = {'ok': True}
            elif action == 'shutdown':
                vd = getattr(self.server, 'vision_daemon', None)
                if vd is not None:
                    vd.stop(permanent=True)
                self.server.store.action('finish', {})
                w = getattr(self.server, 'desktop_widget', None)
                if w is not None:
                    w.request_command('quit')
                self.respond({'ok': True})
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return
            elif action == 'extension_folder':
                open_folder(EXTENSION_ROOT)
                result = {'ok': True, 'extension_path': str(EXTENSION_ROOT)}
            elif action == 'open_browser_extension':
                result = open_default_browser_extension_setup()
            elif action == 'guard_one_click':
                result = self.server.store.context.activate_one_click_guard()
                if data.get('launch_browser'):
                    result.update(launch_protected_browser_one_click())
            elif action == 'open_web_site':
                result = open_minimalist_website()
            elif action == 'coach_models':
                available, models = list_ollama_models()
                result = {'ok': True, 'available': available, 'models': models, 'recommended': 'inkling-2-mini'}
            elif action == 'mentor_feedback':
                result = self.server.store.record_mentor_feedback(data)
            elif action == 'mentor_ack':
                result = self.server.store.acknowledge_pending_intervention()
            elif action == 'alert_feedback':
                result = self.server.store.record_alert_feedback(data)
            elif action == 'alert_feedback_dismiss':
                result = self.server.store.dismiss_pending_alert_feedback(data.get('alert_id'))
            elif action == 'pilot_survey':
                result = self.server.store.record_pilot_survey(data)
            elif action == 'open_pilot_survey':
                w = getattr(self.server, 'desktop_widget', None)
                if w is not None:
                    w.request_command('open_pilot_survey')
                result = {'ok': True, 'widget': bool(w)}
            elif action == 'reflection':
                result = self.server.store.record_reflection(data)
            elif action == 'mentor_notify':
                now_m = time.monotonic()
                force = bool(data.get('force'))
                title_n = data.get('title') or 'Compasso · Mentor Científico'
                msg_n = data.get('message') or ''
                proto_n = data.get('protocol') or 'general'
                sp = detect_smart_pause(
                    self.server.store.live.get('app', ''),
                    self.server.store.live.get('window_title', ''),
                )
                if not force and sp['active']:
                    result = {'ok': True, 'sent': False, 'deferred': True, 'reason': sp['label']}
                elif force or (now_m - self.server.store.last_native_notify >= 180):
                    alert_item = self.server.store.register_alert_for_feedback(
                        protocol=proto_n,
                        title=title_n,
                        message=msg_n,
                        source=data.get('source') or 'panel',
                    )
                    sent = send_native_notification(
                        title=title_n,
                        message=msg_n,
                        subtitle=data.get('subtitle') or 'Aprendizagem Autorregulada',
                    )
                    if sent:
                        self.server.store.last_native_notify = now_m
                    result = {'ok': True, 'sent': sent, 'alert_id': alert_item['id']}
                else:
                    result = {'ok': True, 'sent': False, 'cooldown': True}
            elif action == 'coach_chat':
                rep = self.server.store.report()
                total_sec = int(rep.get('total') or 0)
                cats = rep.get('categories') or {}
                focus_sec = int(cats.get('focus') or 0) + int(cats.get('study') or 0)
                dist_sec = int(cats.get('distraction') or 0)
                apps_list = rep.get('apps') or []
                ctx_summary = {
                    'day': rep.get('day'),
                    'total_seconds': total_sec,
                    'focus_pct': round(100 * focus_sec / total_sec) if total_sec else 0,
                    'distraction_pct': round(100 * dist_sec / total_sec) if total_sec else 0,
                    'window_switches': int(rep.get('window_switches') or rep.get('switches') or 0),
                    'top_app': apps_list[0]['app'] if apps_list else '',
                    'top_apps': [{'app': a['app'], 'category': a['category'], 'seconds': a['seconds']} for a in apps_list[:5]],
                    'scenario': str(data.get('scenario') or 'Estudo'),
                    'positives': [str(x)[:140] for x in (data.get('positives') or [])[:3]],
                    'negatives': [str(x)[:140] for x in (data.get('negatives') or [])[:3]],
                    'active_triggers': [
                        {'title': str(t.get('title', ''))[:90], 'avoid': str(t.get('avoid', ''))[:160]}
                        for t in (data.get('active_triggers') or [])[:3] if isinstance(t, dict)
                    ],
                }
                result = coach_dialogue(
                    message=data.get('message', ''),
                    context_summary=ctx_summary,
                    model=data.get('model', 'inkling-2-mini'),
                    history=data.get('history') or [],
                    prefer_ollama=bool(data.get('prefer_ollama', True)),
                )
            else:
                result = self.server.store.action(action, data)
            self.respond(result)
        except (ValueError, TypeError, KeyError) as e:
            self.respond({'error': str(e)}, 400)
        except Exception as e:
            self.respond({'error': 'Falha local: ' + str(e)}, 500)


def _register_mime_types():
    for mime, ext in (
        ('application/wasm', '.wasm'),
        ('font/woff2', '.woff2'),
        ('image/svg+xml', '.svg'),
        ('application/javascript', '.js'),
        ('application/javascript', '.mjs'),
        ('text/css', '.css'),
    ):
        mimetypes.add_type(mime, ext)


class SingleInstanceHTTPServer(ThreadingHTTPServer):
    # No Windows, SO_REUSEADDR permite duas instancias na mesma porta silenciosamente; desabilitamos.
    allow_reuse_address = (os.name != 'nt')


_INSTANCE_MUTEX_HANDLE = None


def _acquire_single_instance_mutex(port):
    """Impede multiplas instancias concorrentes do servidor no Windows."""
    global _INSTANCE_MUTEX_HANDLE
    if os.name != 'nt':
        return True
    try:
        k = C.WinDLL('kernel32', use_last_error=True)
        k.CreateMutexW.argtypes = [C.c_void_p, W.BOOL, W.LPCWSTR]
        k.CreateMutexW.restype = W.HANDLE
        handle = k.CreateMutexW(None, False, f'Local\\CompassoServer_{int(port)}')
        err = C.get_last_error()
        if not handle:
            return True
        if err == 183:  # ERROR_ALREADY_EXISTS
            k.CloseHandle(handle)
            return False
        _INSTANCE_MUTEX_HANDLE = handle
        return True
    except Exception:
        return True


def _ping_running_instance(port):
    try:
        import urllib.request
        with urllib.request.urlopen(f'http://127.0.0.1:{int(port)}/api/widget_ping', timeout=1.5) as resp:
            return resp.status == 200
    except Exception:
        return False


def main():
    parser = argparse.ArgumentParser(description='Compasso — Estúdio local de foco e ritmo (Windows, macOS e Linux)')
    parser.add_argument('--open', action='store_true', help='Abrir janela do Compasso após iniciar o servidor')
    parser.add_argument('--no-tray', action='store_true', help='Desativar widget nativo e bandeja (Windows)')
    parser.add_argument('--startup', action='store_true', help='Modo inicialização automática com o sistema')
    parser.add_argument('--no-open', action='store_true', help='Iniciar apenas o servidor HTTP local')
    parser.add_argument('--no-autostart', action='store_true', help='Desativar início automático da sessão contínua ao subir o servidor')
    parser.add_argument('--no-vision-daemon', action='store_true', help='Desativar daemon contínuo de visão local em segundo plano')
    args = parser.parse_args()
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    _register_mime_types()

    if not _acquire_single_instance_mutex(PORT):
        # Ja existe instancia ativa: acorda/pulsa o relogio na Area de Trabalho (ou abre o painel se --open)
        _ping_running_instance(PORT)
        if args.open and not args.no_open:
            open_window(False)
        return

    try:
        server = SingleInstanceHTTPServer(('127.0.0.1', PORT), Handler)
    except OSError:
        _ping_running_instance(PORT)
        if args.open and not args.no_open:
            open_window(False)
        return
    server.store = Store(os.environ.get('COMPASSO_DB', str(DATA_ROOT / 'compasso.sqlite3')))
    server.desktop_widget = None
    server.vision_daemon = None
    checkpoint = DATA_ROOT / 'maintenance-resume.json'
    if checkpoint.is_file():
        try:
            server.store.resume_maintenance(json.loads(checkpoint.read_text(encoding='utf-8')))
        except (ValueError, KeyError, TypeError):
            pass
        checkpoint.unlink(missing_ok=True)
    if not args.no_autostart:
        server.store.ensure_autonomous_session(register_startup=True, enable_os_notify=True)

    # Daemon contínuo de visão local: mantém a webcam mapeando em 2º plano mesmo com o Painel fechado
    if not args.no_vision_daemon and not os.environ.get('COMPASSO_NO_VISION_DAEMON'):
        try:
            from vision_daemon import VisionDaemon
            vd = VisionDaemon(port=PORT, token=server.store.token, data_root=DATA_ROOT)
            server.vision_daemon = vd
            server.store.vision_daemon = vd
            if vd.available and server.store.vision_state.get('enabled', True):
                threading.Timer(0.9, vd.start).start()
        except Exception:
            server.vision_daemon = None
            server.store.vision_daemon = None

    def collect():
        while True:
            time.sleep(1)
            server.store.tick()
            server.store.context.tick()

    threading.Thread(target=collect, daemon=True).start()

    has_win_desktop_widget = False
    widget = None
    if os.name == 'nt' and not args.no_tray:
        try:
            from desktop_widget import DesktopClockWidget
            icon_file = ASSETS / 'compasso.ico' if (ASSETS / 'compasso.ico').is_file() else (ROOT / '_internal' / 'compasso.ico')
            widget = DesktopClockWidget(
                store=server.store,
                port=PORT,
                data_root=DATA_ROOT,
                icon_path=icon_file,
                on_shutdown=server.shutdown,
            )
            server.desktop_widget = widget
            register_windows_notifier(widget.show_balloon)
            has_win_desktop_widget = True
        except Exception:
            widget = None
            has_win_desktop_widget = False

    # No Windows com widget nativo de Area de Trabalho ativo, --startup/padrao abre SOMENTE o relogio sem quadro;
    # a janela do painel so abre quando --open for explicitamente solicitado (ou em macOS/Linux).
    should_open_browser = (not args.no_open) and (
        args.open if has_win_desktop_widget else (args.open or args.startup or FROZEN)
    )
    if should_open_browser:
        threading.Timer(0.7, lambda: open_window(args.startup and not args.open)).start()
    if sys.stdout is not None:
        print(f'Compasso ({get_os_label()}) em http://127.0.0.1:{PORT}', flush=True)
        print(f'Estúdio Web Alba: http://127.0.0.1:{PORT}/site.html', flush=True)
    try:
        if widget is not None:
            # Tkinter DEVE rodar na thread principal no Windows; o servidor HTTP roda em daemon thread.
            threading.Thread(target=server.serve_forever, daemon=True, name='CompassoHTTP').start()
            widget.run()
        else:
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if getattr(server, 'vision_daemon', None) is not None:
            try:
                server.vision_daemon.stop(permanent=True)
            except Exception:
                pass
        if server.desktop_widget is not None:
            server.desktop_widget.request_command('quit')
        try:
            server.shutdown()
        except Exception:
            pass
        server.store.action('finish', {})
        server.server_close()


if __name__ == '__main__':
    main()
