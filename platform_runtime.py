"""Cross-platform OS integration for Compasso (Windows, macOS Apple Silicon/Intel, Linux).

Uses Python standard library + native OS frameworks only (zero third-party pip packages):
- Windows: Win32 user32/kernel32/gdi32 hooks, Registry Run key, Edge/Chrome app window.
- macOS:   CoreGraphics (idle time, cursor tracking, passive listen-only CGEventTap),
           JXA/AppleScript (frontmost app & window title), screencapture + sips,
           LaunchAgent plist, Chrome/Brave/Edge/Safari & Finder integration.
"""
import ctypes as C
import json
import math
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser

if os.name == 'nt':
    from ctypes import wintypes as W
else:
    W = None

INPUT_COUNTERS = ('keys', 'clicks', 'scroll', 'moves', 'mouse_distance')
LAUNCH_AGENT_LABEL = 'com.grupozeta.compasso'


def get_platform_id():
    if sys.platform == 'darwin':
        return 'macos'
    if os.name == 'nt':
        return 'windows'
    return 'linux'


def get_os_label():
    return {'windows': 'Windows', 'macos': 'macOS', 'linux': 'Linux'}[get_platform_id()]


def get_data_root(root, frozen=False):
    root = Path(root)
    if sys.platform == 'darwin':
        return Path.home() / 'Library' / 'Application Support' / 'Compasso'
    if os.name == 'nt':
        return (Path(os.environ.get('LOCALAPPDATA', str(root))) / 'Compasso') if frozen else (root / 'data')
    xdg = os.environ.get('XDG_DATA_HOME')
    if xdg:
        return Path(xdg) / 'Compasso'
    return (Path.home() / '.local' / 'share' / 'Compasso') if frozen else (root / 'data')


def resolve_web_root(assets, root):
    for candidate in (Path(assets) / 'web', Path(root) / 'web', Path(root) / '_internal' / 'web'):
        if (candidate / 'index.html').is_file():
            return candidate
    return Path(root) / '_internal' / 'web'


# ---------------------------------------------------------------------------
# Windows Native Monitor (Win32 hooks + active window + idle)
# ---------------------------------------------------------------------------
class WindowsMonitor:
    def __init__(self):
        self.available = os.name == 'nt' and W is not None
        self.lock = threading.Lock()
        self.counts = dict(keys=0, clicks=0, scroll=0, moves=0, mouse_distance=0.0)
        self.mouse_position = None
        self.hooks_ready = False
        if self.available:
            self.u = C.WinDLL('user32', use_last_error=True)
            self.k = C.WinDLL('kernel32', use_last_error=True)
            self.u.GetForegroundWindow.restype = W.HWND
            self.u.GetWindowThreadProcessId.argtypes = [W.HWND, C.POINTER(W.DWORD)]
            self.u.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
            self.u.GetCursorPos.argtypes = [C.POINTER(W.POINT)]
            point = W.POINT()
            if self.u.GetCursorPos(C.byref(point)):
                self.mouse_position = (point.x, point.y)
            self.k.OpenProcess.restype = W.HANDLE
            self.k.OpenProcess.argtypes = [W.DWORD, W.BOOL, W.DWORD]
            self.k.QueryFullProcessImageNameW.argtypes = [W.HANDLE, W.DWORD, W.LPWSTR, C.POINTER(W.DWORD)]
            self.k.CloseHandle.argtypes = [W.HANDLE]
            threading.Thread(target=self._hooks, daemon=True).start()

    def _hooks(self):
        result_type = C.c_ssize_t
        callback = C.WINFUNCTYPE(result_type, C.c_int, W.WPARAM, W.LPARAM)
        self.u.SetWindowsHookExW.argtypes = [C.c_int, callback, W.HINSTANCE, W.DWORD]
        self.u.SetWindowsHookExW.restype = W.HANDLE
        self.u.CallNextHookEx.argtypes = [W.HANDLE, C.c_int, W.WPARAM, W.LPARAM]
        self.u.CallNextHookEx.restype = result_type
        self.k.GetModuleHandleW.argtypes = [W.LPCWSTR]
        self.k.GetModuleHandleW.restype = W.HMODULE

        def keyboard(code, msg, data):
            if code >= 0 and msg in (0x100, 0x104):
                with self.lock:
                    self.counts['keys'] += 1
            return self.u.CallNextHookEx(None, code, msg, data)

        class MouseEvent(C.Structure):
            _fields_ = [('pt', W.POINT), ('mouseData', W.DWORD), ('flags', W.DWORD),
                        ('time', W.DWORD), ('dwExtraInfo', C.c_size_t)]

        def mouse(code, msg, data):
            if code >= 0:
                event = C.cast(data, C.POINTER(MouseEvent)).contents
                self.record_mouse(msg, event.pt.x, event.pt.y)
            return self.u.CallNextHookEx(None, code, msg, data)

        self._keyboard, self._mouse = callback(keyboard), callback(mouse)
        module = self.k.GetModuleHandleW(None)
        self._kh = self.u.SetWindowsHookExW(13, self._keyboard, module, 0)
        self._mh = self.u.SetWindowsHookExW(14, self._mouse, module, 0)
        self.hooks_ready = bool(self._kh and self._mh)
        msg = W.MSG()
        while self.u.GetMessageW(C.byref(msg), None, 0, 0) > 0:
            self.u.TranslateMessage(C.byref(msg))
            self.u.DispatchMessageW(C.byref(msg))

    def record_mouse(self, msg, x, y):
        """No click targets or raw trajectory: totals and latest position only."""
        with self.lock:
            if msg == 0x200:
                position = (x, y)
                if self.mouse_position is not None and position != self.mouse_position:
                    self.counts['moves'] += 1
                    self.counts['mouse_distance'] += math.hypot(x - self.mouse_position[0], y - self.mouse_position[1])
                self.mouse_position = position
            elif msg in (0x201, 0x204, 0x207, 0x20B):
                self.counts['clicks'] += 1
            elif msg in (0x20A, 0x20E):
                self.counts['scroll'] += 1

    def snapshot(self):
        if not self.available:
            return dict(app='Monitor indisponível', idle=0, **dict.fromkeys(INPUT_COUNTERS, 0), hooks=False,
                        mouse_x=None, mouse_y=None, window_id='', window_title='')
        hwnd = self.u.GetForegroundWindow()
        pid = W.DWORD()
        self.u.GetWindowThreadProcessId(hwnd, C.byref(pid))
        title = C.create_unicode_buffer(513)
        self.u.GetWindowTextW(hwnd, title, len(title))
        handle = self.k.OpenProcess(0x1000, False, pid.value)
        app = 'Windows / protegido'
        if handle:
            size, name = W.DWORD(32768), C.create_unicode_buffer(32768)
            if self.k.QueryFullProcessImageNameW(handle, 0, name, C.byref(size)):
                app = Path(name.value).stem
            self.k.CloseHandle(handle)

        class LastInput(C.Structure):
            _fields_ = [('cbSize', W.UINT), ('dwTime', W.DWORD)]

        info = LastInput(C.sizeof(LastInput), 0)
        self.u.GetLastInputInfo(C.byref(info))
        self.k.GetTickCount.restype = W.DWORD
        idle = ((self.k.GetTickCount() - info.dwTime) & 0xffffffff) / 1000
        with self.lock:
            counts = self.counts.copy()
            position = self.mouse_position
        return dict(app=app, idle=round(idle), hooks=self.hooks_ready, **counts,
                    mouse_x=position[0] if position else None, mouse_y=position[1] if position else None,
                    window_id=f'{pid.value}:{int(hwnd or 0):x}', window_title=title.value)


# ---------------------------------------------------------------------------
# macOS Native Monitor (CoreGraphics + JXA/AppKit + listen-only CGEventTap)
# ---------------------------------------------------------------------------
_MAC_FRONTMOST_JXA = r'''
ObjC.import('AppKit');
ObjC.import('CoreGraphics');
(function () {
  var ws = $.NSWorkspace.sharedWorkspace;
  var app = ws.frontmostApplication;
  var name = app ? ObjC.unwrap(app.localizedName) : 'macOS';
  var pid = app ? Number(app.processIdentifier) : 0;
  var title = '';
  var winId = 0;
  var bounds = null;
  try {
    var se = Application('System Events');
    var procs = se.processes.whose({ unixId: pid });
    if (procs.length > 0 && procs[0].windows.length > 0) {
      title = String(procs[0].windows[0].name() || '');
    }
  } catch (e) {}
  try {
    // kCGWindowListOptionOnScreenOnly (1) | kCGWindowListExcludeDesktopElements (16) = 17
    var infoList = $.CGWindowListCopyWindowInfo(17, 0);
    if (infoList) {
      var arr = ObjC.deepUnwrap(infoList);
      for (var i = 0; i < arr.length; i++) {
        var w = arr[i];
        if (w.kCGWindowOwnerPID === pid && (w.kCGWindowLayer || 0) === 0) {
          winId = Number(w.kCGWindowNumber || 0);
          if (!title && w.kCGWindowName) title = String(w.kCGWindowName);
          if (w.kCGWindowBounds) {
            bounds = {
              x: Math.round(Number(w.kCGWindowBounds.X || 0)),
              y: Math.round(Number(w.kCGWindowBounds.Y || 0)),
              w: Math.round(Number(w.kCGWindowBounds.Width || 0)),
              h: Math.round(Number(w.kCGWindowBounds.Height || 0))
            };
          }
          break;
        }
      }
    }
  } catch (e) {}
  return JSON.stringify({ app: name || 'macOS', pid: pid, title: title || '', winId: winId, bounds: bounds });
})();
'''


class _CGPoint(C.Structure):
    _fields_ = [('x', C.c_double), ('y', C.c_double)]


class MacOSMonitor:
    """Native macOS monitor requiring zero pip dependencies.

    - Active app & PID: always available via NSWorkspace (JXA).
    - Window title & CGWindowID: available via CoreGraphics / System Events (enhanced with Accessibility).
    - Idle time & cursor coordinates/movement: always available via CoreGraphics.
    - Keyboard/click/scroll totals: passive listen-only CGEventTap when Input Monitoring is granted.
    """

    def __init__(self, start_threads=True):
        self.available = sys.platform == 'darwin'
        self.lock = threading.Lock()
        self.counts = dict(keys=0, clicks=0, scroll=0, moves=0, mouse_distance=0.0)
        self.mouse_position = None
        self.hooks_ready = False
        self._frontmost = dict(app='macOS', pid=0, title='', win_id=0, bounds=None)
        self._cg = None
        self._cf = None
        if self.available:
            self._load_frameworks()
            if start_threads:
                threading.Thread(target=self._poll_frontmost_loop, daemon=True).start()
                threading.Thread(target=self._poll_cursor_loop, daemon=True).start()
                threading.Thread(target=self._event_tap_loop, daemon=True).start()

    def _load_frameworks(self):
        try:
            cg = C.CDLL('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
            cf = C.CDLL('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
            cg.CGEventSourceSecondsSinceLastEventType.argtypes = [C.c_int32, C.c_uint32]
            cg.CGEventSourceSecondsSinceLastEventType.restype = C.c_double
            cg.CGEventCreate.argtypes = [C.c_void_p]
            cg.CGEventCreate.restype = C.c_void_p
            cg.CGEventGetLocation.argtypes = [C.c_void_p]
            cg.CGEventGetLocation.restype = _CGPoint
            cf.CFRelease.argtypes = [C.c_void_p]
            cf.CFRelease.restype = None
            self._cg = cg
            self._cf = cf
        except OSError:
            self._cg = None
            self._cf = None

    def _read_cursor(self):
        if not self._cg or not self._cf:
            return None
        ev = self._cg.CGEventCreate(None)
        if not ev:
            return None
        try:
            pt = self._cg.CGEventGetLocation(ev)
            if math.isfinite(pt.x) and math.isfinite(pt.y):
                return (int(round(pt.x)), int(round(pt.y)))
            return None
        finally:
            self._cf.CFRelease(ev)

    def _read_idle_seconds(self):
        if not self._cg:
            return 0.0
        try:
            # kCGEventSourceStateCombinedSessionState = 1, kCGAnyInputEventType = 0xFFFFFFFF
            secs = float(self._cg.CGEventSourceSecondsSinceLastEventType(1, 0xFFFFFFFF))
            return max(0.0, secs) if math.isfinite(secs) else 0.0
        except Exception:
            return 0.0

    def _poll_cursor_loop(self):
        while True:
            pos = self._read_cursor()
            if pos is not None:
                self.record_cursor_position(pos[0], pos[1])
            time.sleep(0.15)

    def record_cursor_position(self, x, y):
        with self.lock:
            position = (int(x), int(y))
            if self.mouse_position is not None and position != self.mouse_position:
                self.counts['moves'] += 1
                self.counts['mouse_distance'] += math.hypot(
                    position[0] - self.mouse_position[0],
                    position[1] - self.mouse_position[1],
                )
            self.mouse_position = position

    def _poll_frontmost_loop(self):
        while True:
            info = query_macos_frontmost()
            if info:
                with self.lock:
                    self._frontmost = info
            time.sleep(0.9)

    def _event_tap_loop(self):
        """Passive listen-only CGEventTap for aggregate key/click/scroll counts (never reads keycodes)."""
        if not self._cg or not self._cf:
            return
        try:
            TAP_CB = C.CFUNCTYPE(C.c_void_p, C.c_void_p, C.c_uint32, C.c_void_p, C.c_void_p)
            self._cg.CGEventTapCreate.argtypes = [
                C.c_uint32, C.c_uint32, C.c_uint32, C.c_uint64, TAP_CB, C.c_void_p
            ]
            self._cg.CGEventTapCreate.restype = C.c_void_p
            self._cg.CGEventTapEnable.argtypes = [C.c_void_p, C.c_bool]
            self._cg.CGEventTapEnable.restype = None
            self._cf.CFMachPortCreateRunLoopSource.argtypes = [C.c_void_p, C.c_void_p, C.c_long]
            self._cf.CFMachPortCreateRunLoopSource.restype = C.c_void_p
            self._cf.CFRunLoopGetCurrent.restype = C.c_void_p
            self._cf.CFRunLoopAddSource.argtypes = [C.c_void_p, C.c_void_p, C.c_void_p]
            self._cf.CFRunLoopRun.restype = None
            mode_ptr = C.c_void_p.in_dll(self._cf, 'kCFRunLoopCommonModes')

            # Event types: LeftDown=1, RightDown=3, KeyDown=10, ScrollWheel=22, OtherMouseDown=25
            mask = (1 << 1) | (1 << 3) | (1 << 10) | (1 << 22) | (1 << 25)
            tap_ref = [None]

            def on_event(proxy, ev_type, event, refcon):
                if ev_type in (0xFFFFFFFE, 0xFFFFFFFF):  # DisabledByTimeout / DisabledByUserInput
                    if tap_ref[0]:
                        self._cg.CGEventTapEnable(tap_ref[0], True)
                    return event
                with self.lock:
                    if ev_type == 10:
                        self.counts['keys'] += 1
                    elif ev_type in (1, 3, 25):
                        self.counts['clicks'] += 1
                    elif ev_type == 22:
                        self.counts['scroll'] += 1
                return event

            self._tap_cb = TAP_CB(on_event)
            # kCGSessionEventTap=1, kCGHeadInsertEventTap=0, kCGEventTapOptionListenOnly=1
            tap = self._cg.CGEventTapCreate(1, 0, 1, mask, self._tap_cb, None)
            if not tap:
                self.hooks_ready = False
                return
            tap_ref[0] = tap
            source = self._cf.CFMachPortCreateRunLoopSource(None, tap, 0)
            if not source:
                self.hooks_ready = False
                return
            run_loop = self._cf.CFRunLoopGetCurrent()
            self._cf.CFRunLoopAddSource(run_loop, source, mode_ptr)
            self._cg.CGEventTapEnable(tap, True)
            self.hooks_ready = True
            self._cf.CFRunLoopRun()
        except Exception:
            self.hooks_ready = False

    def snapshot(self):
        if not self.available:
            return dict(app='Monitor indisponível', idle=0, **dict.fromkeys(INPUT_COUNTERS, 0), hooks=False,
                        mouse_x=None, mouse_y=None, window_id='', window_title='')
        idle = self._read_idle_seconds()
        with self.lock:
            counts = self.counts.copy()
            position = self.mouse_position
            fm = self._frontmost.copy()
        pid = fm.get('pid') or 0
        win_id = fm.get('win_id') or 0
        return dict(
            app=fm.get('app') or 'macOS',
            idle=round(idle),
            hooks=self.hooks_ready,
            **counts,
            mouse_x=position[0] if position else None,
            mouse_y=position[1] if position else None,
            window_id=f'{pid}:{int(win_id):x}',
            window_title=fm.get('title') or '',
        )


class NullMonitor:
    def __init__(self):
        self.available = False
        self.hooks_ready = False

    def snapshot(self):
        return dict(app='Monitor indisponível', idle=0, **dict.fromkeys(INPUT_COUNTERS, 0), hooks=False,
                    mouse_x=None, mouse_y=None, window_id='', window_title='')


def create_monitor():
    if os.name == 'nt':
        return WindowsMonitor()
    if sys.platform == 'darwin':
        return MacOSMonitor()
    return NullMonitor()


def query_macos_frontmost():
    """Query active macOS app, PID, window title, CGWindowID and bounds via JXA."""
    if sys.platform != 'darwin':
        return None
    try:
        proc = subprocess.run(
            ['osascript', '-l', 'JavaScript', '-e', _MAC_FRONTMOST_JXA],
            capture_output=True, text=True, timeout=1.2, check=False,
        )
        if proc.returncode != 0 or not proc.stdout.strip():
            return None
        data = json.loads(proc.stdout.strip())
        return dict(
            app=str(data.get('app') or 'macOS')[:300],
            pid=int(data.get('pid') or 0),
            title=str(data.get('title') or '')[:512],
            win_id=int(data.get('winId') or 0),
            bounds=data.get('bounds'),
        )
    except Exception:
        return None


# ---------------------------------------------------------------------------
# macOS Foreground Window Screenshot (screencapture + sips)
# ---------------------------------------------------------------------------
def capture_foreground_macos(expected_window_id):
    """Capture ONLY the active foreground window on macOS, resized to <=1440x1000 PNG."""
    if sys.platform != 'darwin':
        raise ValueError('Captura macOS disponível apenas no macOS.')
    fm = query_macos_frontmost()
    if not fm:
        raise ValueError('Não foi possível identificar a janela ativa no macOS.')
    current_hex = f'{int(fm.get("win_id") or 0):x}'
    expected_hex = str(expected_window_id or '').split(':')[-1]
    if expected_hex and expected_hex != '0' and current_hex != '0' and current_hex != expected_hex:
        raise ValueError('A janela mudou; captura ignorada.')

    fd, tmp_path = tempfile.mkstemp(prefix='compasso-cap-', suffix='.png')
    os.close(fd)
    tmp = Path(tmp_path)
    try:
        win_id = int(fm.get('win_id') or 0)
        bounds = fm.get('bounds') or {}
        if win_id > 0:
            cmd = ['/usr/sbin/screencapture', '-x', '-o', '-l', str(win_id), str(tmp)]
        elif bounds.get('w', 0) >= 40 and bounds.get('h', 0) >= 40:
            rect = f"{bounds['x']},{bounds['y']},{bounds['w']},{bounds['h']}"
            cmd = ['/usr/sbin/screencapture', '-x', '-R', rect, str(tmp)]
        else:
            raise ValueError('Janela pequena ou indisponível para captura.')
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=8, check=False)
        if res.returncode != 0 or not tmp.is_file() or tmp.stat().st_size == 0:
            raise ValueError(
                'Permissão necessária no macOS: habilite "Gravação de Tela" para o Terminal/Python em '
                'Ajustes do Sistema → Privacidade e Segurança.'
            )
        # Resize to <= 1440px wide / 1000px high using native macOS sips
        sips = '/usr/bin/sips'
        if Path(sips).is_file():
            subprocess.run([sips, '--resampleWidth', '1440', str(tmp)], capture_output=True, timeout=5, check=False)
            info = subprocess.run([sips, '-g', 'pixelHeight', str(tmp)], capture_output=True, text=True, timeout=5, check=False)
            for line in info.stdout.splitlines():
                if 'pixelHeight:' in line:
                    try:
                        if int(line.split(':', 1)[1].strip()) > 1000:
                            subprocess.run([sips, '--resampleHeight', '1000', str(tmp)], capture_output=True, timeout=5, check=False)
                    except ValueError:
                        pass
        data = tmp.read_bytes()
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('Falha ao gerar imagem PNG da captura.')
        return data
    finally:
        tmp.unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# Auto-start (Windows Registry Run key & macOS LaunchAgent plist)
# ---------------------------------------------------------------------------
def macos_launch_agent_path():
    return Path.home() / 'Library' / 'LaunchAgents' / f'{LAUNCH_AGENT_LABEL}.plist'


def build_macos_launch_agent_payload(root, frozen=False, python_executable=None):
    exe = python_executable or sys.executable
    args = [str(exe), '--startup'] if frozen else [str(exe), str(Path(root) / 'app.py'), '--startup']
    return {
        'Label': LAUNCH_AGENT_LABEL,
        'ProgramArguments': args,
        'WorkingDirectory': str(Path(root)),
        'RunAtLoad': True,
        'KeepAlive': False,
        'StandardOutPath': str(Path.home() / 'Library' / 'Logs' / 'Compasso.log'),
        'StandardErrorPath': str(Path.home() / 'Library' / 'Logs' / 'Compasso.err.log'),
    }


def startup_enabled():
    if sys.platform == 'darwin':
        return macos_launch_agent_path().is_file()
    if os.name == 'nt':
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\Microsoft\Windows\CurrentVersion\Run') as key:
                return bool(winreg.QueryValueEx(key, 'Compasso')[0])
        except OSError:
            return False
    return False


def set_startup(enabled, root, frozen=False):
    root = Path(root)
    if sys.platform == 'darwin':
        plist_path = macos_launch_agent_path()
        uid = os.getuid() if hasattr(os, 'getuid') else None
        if enabled:
            plist_path.parent.mkdir(parents=True, exist_ok=True)
            payload = build_macos_launch_agent_payload(root, frozen=frozen)
            with plist_path.open('wb') as fh:
                plistlib.dump(payload, fh)
            if uid is not None:
                subprocess.run(['launchctl', 'bootstrap', f'gui/{uid}', str(plist_path)], capture_output=True, check=False)
        else:
            if uid is not None:
                subprocess.run(['launchctl', 'bootout', f'gui/{uid}/{LAUNCH_AGENT_LABEL}'], capture_output=True, check=False)
            plist_path.unlink(missing_ok=True)
        return
    if os.name == 'nt':
        import winreg
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r'Software\Microsoft\Windows\CurrentVersion\Run') as key:
            if enabled:
                vbs = root / 'Iniciar-Compasso.vbs'
                if frozen:
                    command = f'"{sys.executable}" --startup'
                elif vbs.is_file():
                    command = f'wscript.exe "{vbs}" --startup'
                else:
                    command = f'"{sys.executable}" "{root / "app.py"}" --startup'
                winreg.SetValueEx(key, 'Compasso', 0, winreg.REG_SZ, command)
            else:
                try:
                    winreg.DeleteValue(key, 'Compasso')
                except FileNotFoundError:
                    pass
        return
    raise ValueError('Inicialização automática disponível no Windows e no macOS.')


# ---------------------------------------------------------------------------
# Cross-Platform Browser / Folder Openers
# ---------------------------------------------------------------------------
def _chromium_candidates():
    if os.name == 'nt':
        return [
            Path(os.environ.get('PROGRAMFILES(X86)', '')) / 'Microsoft/Edge/Application/msedge.exe',
            Path(os.environ.get('PROGRAMFILES', '')) / 'Microsoft/Edge/Application/msedge.exe',
            Path(os.environ.get('PROGRAMFILES', '')) / 'Google/Chrome/Application/chrome.exe',
            Path(os.environ.get('PROGRAMFILES(X86)', '')) / 'Google/Chrome/Application/chrome.exe',
            Path(os.environ.get('LOCALAPPDATA', '')) / 'BraveSoftware/Brave-Browser/Application/brave.exe',
        ]
    if sys.platform == 'darwin':
        return [
            Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
            Path('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'),
            Path('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'),
            Path('/Applications/Arc.app/Contents/MacOS/Arc'),
            Path('/Applications/Chromium.app/Contents/MacOS/Chromium'),
        ]
    return [Path(p) for p in (shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('brave-browser')) if p]


def _spawn_detached(cmd):
    kwargs = {
        'stdin': subprocess.DEVNULL,
        'stdout': subprocess.DEVNULL,
        'stderr': subprocess.DEVNULL,
    }
    if os.name != 'nt':
        kwargs['start_new_session'] = True
    return subprocess.Popen(cmd, **kwargs)


def open_app_window(url, data_root):
    for browser in _chromium_candidates():
        if browser.is_file():
            try:
                _spawn_detached([
                    str(browser),
                    f'--app={url}',
                    '--window-size=1080,820',
                    '--disable-logging',
                    '--log-level=3',
                    f'--user-data-dir={Path(data_root) / "browser"}',
                ])
                return str(browser.name)
            except OSError:
                continue
    if sys.platform == 'darwin':
        _spawn_detached(['open', url])
        return 'default'
    webbrowser.open(url)
    return 'default'


def open_folder(path):
    target = str(Path(path))
    if os.name == 'nt':
        _spawn_detached(['explorer.exe', target])
        return True
    if sys.platform == 'darwin':
        _spawn_detached(['open', target])
        return True
    opener = shutil.which('xdg-open')
    if opener:
        _spawn_detached([opener, target])
        return True
    return False


def launch_protected_browser(extension_root, site_url):
    for browser in _chromium_candidates():
        if browser.is_file():
            try:
                _spawn_detached([
                    str(browser),
                    f'--load-extension={extension_root}',
                    '--disable-logging',
                    '--log-level=3',
                    '--new-window',
                    site_url,
                ])
                return {'ok': True, 'launched': str(browser.name), 'extension_path': str(extension_root)}
            except OSError:
                continue
    webbrowser.open(site_url)
    return {'ok': True, 'launched': None, 'extension_path': str(extension_root)}


def send_native_notification(title, message, subtitle='Compasso Cognitivo'):
    """Dispara notificação nativa não-bloqueante no macOS (Notification Center) ou Windows (Balão/Toast)."""
    t = str(title or 'Compasso Cognitivo').replace('\r', ' ').replace('\n', ' ').strip()[:110]
    m = str(message or '').replace('\r', ' ').replace('\n', ' ').strip()[:240]
    s = str(subtitle or 'Compasso Cognitivo').replace('\r', ' ').replace('\n', ' ').strip()[:90]
    if not m:
        return False
    try:
        if sys.platform == 'darwin':
            _spawn_detached([
                'osascript',
                '-e', 'on run argv',
                '-e', 'display notification (item 2 of argv) with title (item 1 of argv) subtitle (item 3 of argv)',
                '-e', 'end run',
                '--', t, m, s,
            ])
            return True
        if os.name == 'nt':
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "Add-Type -AssemblyName System.Drawing; "
                "$n = New-Object System.Windows.Forms.NotifyIcon; "
                "$n.Icon = [System.Drawing.SystemIcons]::Information; "
                "$n.BalloonTipTitle = $env:COMPASSO_NT_TITLE; "
                "$n.BalloonTipText = $env:COMPASSO_NT_MSG; "
                "$n.Visible = $true; "
                "$n.ShowBalloonTip(5000); "
                "Start-Sleep -Milliseconds 5400; "
                "$n.Dispose()"
            )
            env = os.environ.copy()
            env['COMPASSO_NT_TITLE'] = t
            env['COMPASSO_NT_MSG'] = m
            subprocess.Popen(
                ['powershell.exe', '-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps_script],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                env=env,
                creationflags=0x08000000,
            )
            return True
        ns = shutil.which('notify-send')
        if ns:
            _spawn_detached([ns, t, m])
            return True
    except OSError:
        return False
    return False
