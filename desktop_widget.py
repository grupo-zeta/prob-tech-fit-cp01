"""Compasso 4.2 PRO — Widget nativo da Area de Trabalho + Bandeja do Windows (100% Python).
Zero PowerShell oculto, zero VBScript e zero dependencias externas:
- Relogio circular translucido (estetica Alba) no canto superior direito, sem quadro externo.
- Fixo exclusivamente na camada da Area de Trabalho (HWND_BOTTOM), nunca cobre outras janelas.
- Ao passar o mouse, revela suavemente todas as opcoes da aplicacao em 1 clique.
- Icone nativo na bandeja do Windows (Shell_NotifyIconW) com menu completo.
"""
from __future__ import annotations

import ctypes as C
from ctypes import wintypes as W
import datetime as D
import json
import math
import os
from pathlib import Path
import threading
import time
import tkinter as tk

from alba_tk import AlbaFigure, state_for
from platform_runtime import open_app_window

WIN_W = 296
WIN_H = 296
DIAL_CX = WIN_W // 2
DIAL_CY = 82
DIAL_R = 70
TRANSPARENT_KEY = '#010203'

ALPHA_REST = 0.66
ALPHA_HOVER = 0.96

# Cores Alba (esmeralda fosco + champanhe dourado + coral suave)
COL_RIM_OUTER = '#9A8E78'
COL_BEZEL = '#233834'
COL_DIAL_BG = '#142321'
COL_DIAL_INNER = '#1C302D'
COL_SHEEN = '#263E3A'
COL_IVORY = '#F5EDE0'
COL_GOLD = '#EFD9B8'
COL_CORAL = '#FF9B57'
COL_MINT = '#8FD1B5'
COL_AMBER = '#F59E0B'
COL_ROSE = '#FCA5A5'
COL_MUTED = '#B4C3BC'
COL_PILL_BG = '#152523'
COL_PILL_BORDER = '#786D5B'
COL_BTN_BG = '#223632'
COL_BTN_HOVER = '#FBF0DE'
COL_BTN_HOVER_FG = '#152523'


# ---------------------------------------------------------------------------
# Win32 Helpers (Desktop HWND_BOTTOM pin + Native System Tray Icon)
# ---------------------------------------------------------------------------
class _WINDOWPOS(C.Structure):
    _fields_ = [
        ('hwnd', W.HWND), ('hwndInsertAfter', W.HWND),
        ('x', C.c_int), ('y', C.c_int), ('cx', C.c_int), ('cy', C.c_int),
        ('flags', W.UINT),
    ]


class _GUID(C.Structure):
    _fields_ = [
        ('Data1', W.DWORD), ('Data2', W.WORD), ('Data3', W.WORD),
        ('Data4', C.c_ubyte * 8),
    ]


class _NOTIFYICONDATAW(C.Structure):
    _fields_ = [
        ('cbSize', W.DWORD),
        ('hWnd', W.HWND),
        ('uID', W.UINT),
        ('uFlags', W.UINT),
        ('uCallbackMessage', W.UINT),
        ('hIcon', W.HICON),
        ('szTip', W.WCHAR * 128),
        ('dwState', W.DWORD),
        ('dwStateMask', W.DWORD),
        ('szInfo', W.WCHAR * 256),
        ('uVersion', W.UINT),
        ('szInfoTitle', W.WCHAR * 64),
        ('dwInfoFlags', W.DWORD),
        ('guidItem', _GUID),
        ('hBalloonIcon', W.HICON),
    ]


class _WNDCLASSEXW(C.Structure):
    _fields_ = [
        ('cbSize', W.UINT), ('style', W.UINT), ('lpfnWndProc', C.c_void_p),
        ('cbClsExtra', C.c_int), ('cbWndExtra', C.c_int), ('hInstance', W.HINSTANCE),
        ('hIcon', W.HANDLE), ('hCursor', W.HANDLE), ('hbrBackground', W.HANDLE),
        ('lpszMenuName', W.LPCWSTR), ('lpszClassName', W.LPCWSTR), ('hIconSm', W.HANDLE),
    ]


def _get_work_area():
    if os.name == 'nt':
        rect = W.RECT()
        if C.WinDLL('user32').SystemParametersInfoW(0x0030, 0, C.byref(rect), 0):
            if rect.right > rect.left and rect.bottom > rect.top:
                return rect.left, rect.top, rect.right, rect.bottom
    return 0, 0, 1920, 1040


def _apply_desktop_exstyle(hwnd):
    if os.name != 'nt' or not hwnd:
        return
    u = C.WinDLL('user32')
    u.GetWindowLongW.argtypes = [W.HWND, C.c_int]
    u.GetWindowLongW.restype = C.c_long
    u.SetWindowLongW.argtypes = [W.HWND, C.c_int, C.c_long]
    u.SetWindowLongW.restype = C.c_long
    ex = u.GetWindowLongW(hwnd, -20)
    # WS_EX_TOOLWINDOW (0x80) + WS_EX_NOACTIVATE (0x08000000); remove APPWINDOW (0x40000) & TOPMOST (0x8)
    desired = (ex | 0x00000080 | 0x08000000) & ~(0x00040000 | 0x00000008)
    if ex != desired:
        u.SetWindowLongW(hwnd, -20, desired)


def _send_to_desktop_bottom(hwnd):
    if os.name != 'nt' or not hwnd:
        return
    u = C.WinDLL('user32')
    u.SetWindowPos.argtypes = [W.HWND, W.HWND, C.c_int, C.c_int, C.c_int, C.c_int, W.UINT]
    u.SetWindowPos.restype = W.BOOL
    # HWND_BOTTOM = 1; SWP_NOSIZE (1) | SWP_NOMOVE (2) | SWP_NOACTIVATE (0x10)
    u.SetWindowPos(hwnd, W.HWND(1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010)


class _Win32TrayIcon:
    """Icone nativo na bandeja do Windows via Shell_NotifyIconW (zero PowerShell)."""

    WM_TRAY = 0x8001
    CMD_SHOW_WIDGET = 1001
    CMD_OPEN_PANEL = 1002
    CMD_OPEN_MENTOR = 1003
    CMD_OPEN_VOICE = 1004
    CMD_OPEN_REPORT = 1005
    CMD_TOP_RIGHT = 1006
    CMD_TOGGLE_PAUSE = 1007
    CMD_QUIT = 1008
    CMD_PILOT_SURVEY = 1009
    CMD_TOGGLE_CAMERA = 1010
    CMD_SNOOZE_CAMERA = 1011

    def __init__(self, icon_path, on_action):
        self.icon_path = Path(icon_path) if icon_path else None
        self.on_action = on_action
        self.hwnd = None
        self._thread = None
        self._wndproc_ref = None
        self._hicon = None
        self._running = False

    def start(self):
        if os.name != 'nt' or self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._run, daemon=True, name='CompassoWinTray')
        self._thread.start()

    def stop(self):
        self._running = False
        if os.name == 'nt' and self.hwnd:
            try:
                u = C.WinDLL('user32')
                u.PostMessageW(self.hwnd, 0x0010, 0, 0)
            except Exception:
                pass

    def _run(self):
        u = C.WinDLL('user32')
        k = C.WinDLL('kernel32')
        s = C.WinDLL('shell32')

        WNDPROC = C.WINFUNCTYPE(C.c_ssize_t, W.HWND, W.UINT, W.WPARAM, W.LPARAM)
        u.DefWindowProcW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
        u.DefWindowProcW.restype = C.c_ssize_t
        u.CreatePopupMenu.restype = W.HMENU
        u.AppendMenuW.argtypes = [W.HMENU, W.UINT, C.c_size_t, W.LPCWSTR]
        u.TrackPopupMenu.argtypes = [W.HMENU, W.UINT, C.c_int, C.c_int, C.c_int, W.HWND, C.c_void_p]
        u.TrackPopupMenu.restype = W.BOOL
        u.DestroyMenu.argtypes = [W.HMENU]
        u.LoadImageW.argtypes = [W.HINSTANCE, W.LPCWSTR, W.UINT, C.c_int, C.c_int, W.UINT]
        u.LoadImageW.restype = W.HANDLE
        s.Shell_NotifyIconW.argtypes = [W.DWORD, C.POINTER(_NOTIFYICONDATAW)]
        s.Shell_NotifyIconW.restype = W.BOOL

        def show_menu(hwnd):
            hmenu = u.CreatePopupMenu()
            if not hmenu:
                return
            items = [
                (self.CMD_SHOW_WIDGET, 'Mostrar / Ocultar Relógio na Área de Trabalho'),
                (self.CMD_OPEN_PANEL, 'Abrir Painel Completo'),
                (self.CMD_OPEN_MENTOR, '✦ Mentor Científico'),
                (self.CMD_OPEN_VOICE, 'Voz & Diálogo'),
                (self.CMD_OPEN_REPORT, 'Desempenho & Relatório'),
                (self.CMD_PILOT_SURVEY, '★ Avaliar piloto (1 hora)'),
                (0, None),
                (self.CMD_TOP_RIGHT, 'Reposicionar no canto superior direito'),
                (self.CMD_TOGGLE_PAUSE, 'Pausar / Retomar Monitoramento'),
                (self.CMD_SNOOZE_CAMERA, 'Pausar câmera por 1 hora / Retomar'),
                (self.CMD_TOGGLE_CAMERA, 'Ligar / Desligar câmera'),
                (0, None),
                (self.CMD_QUIT, 'Encerrar Compasso'),
            ]
            for cid, label in items:
                if label is None:
                    u.AppendMenuW(hmenu, 0x0800, 0, None)  # MF_SEPARATOR
                else:
                    u.AppendMenuW(hmenu, 0x0000, cid, label)  # MF_STRING
            pt = W.POINT()
            u.GetCursorPos(C.byref(pt))
            u.SetForegroundWindow(hwnd)
            cmd = u.TrackPopupMenu(hmenu, 0x0100 | 0x0002, pt.x, pt.y, 0, hwnd, None)
            u.PostMessageW(hwnd, 0, 0, 0)
            u.DestroyMenu(hmenu)
            if cmd:
                self._dispatch(int(cmd))

        def wnd_proc(hwnd, msg, wparam, lparam):
            if msg == self.WM_TRAY:
                ev = int(lparam) & 0xFFFF
                if ev in (0x0205, 0x007B):  # WM_RBUTTONUP / WM_CONTEXTMENU
                    show_menu(hwnd)
                    return 0
                if ev == 0x0203:  # WM_LBUTTONDBLCLK
                    self._dispatch(self.CMD_OPEN_PANEL)
                    return 0
                if ev == 0x0202:  # WM_LBUTTONUP
                    self._dispatch(self.CMD_SHOW_WIDGET)
                    return 0
            elif msg == 0x0010:  # WM_CLOSE
                u.DestroyWindow(hwnd)
                return 0
            elif msg == 0x0002:  # WM_DESTROY
                u.PostQuitMessage(0)
                return 0
            return u.DefWindowProcW(hwnd, msg, wparam, lparam)

        self._wndproc_ref = WNDPROC(wnd_proc)
        hinst = k.GetModuleHandleW(None)
        cls_name = f'CompassoTrayHost_{os.getpid()}'
        wc = _WNDCLASSEXW(
            C.sizeof(_WNDCLASSEXW), 0, C.cast(self._wndproc_ref, C.c_void_p),
            0, 0, hinst, None, None, None, None, cls_name, None,
        )
        u.RegisterClassExW(C.byref(wc))
        hwnd = u.CreateWindowExW(0, cls_name, 'CompassoTray', 0, 0, 0, 0, 0, None, None, hinst, None)
        if not hwnd:
            return
        self.hwnd = hwnd

        hicon = None
        if self.icon_path and self.icon_path.is_file():
            hicon = u.LoadImageW(None, str(self.icon_path), 1, 32, 32, 0x0010)
        if not hicon:
            hicon = u.LoadIconW(None, W.LPCWSTR(32512))  # IDI_APPLICATION
        self._hicon = hicon

        nid = _NOTIFYICONDATAW()
        nid.cbSize = C.sizeof(_NOTIFYICONDATAW)
        nid.hWnd = hwnd
        nid.uID = 1
        nid.uFlags = 0x0001 | 0x0002 | 0x0004  # NIF_MESSAGE | NIF_ICON | NIF_TIP
        nid.uCallbackMessage = self.WM_TRAY
        nid.hIcon = hicon
        nid.szTip = 'Compasso 4.2 PRO — Relógio na Área de Trabalho'
        s.Shell_NotifyIconW(0, C.byref(nid))  # NIM_ADD

        msg = W.MSG()
        while self._running and u.GetMessageW(C.byref(msg), None, 0, 0) > 0:
            u.TranslateMessage(C.byref(msg))
            u.DispatchMessageW(C.byref(msg))

        try:
            s.Shell_NotifyIconW(2, C.byref(nid))  # NIM_DELETE
        except Exception:
            pass
        self.hwnd = None

    def set_tip(self, text):
        """Atualiza o texto ao passar o mouse no ícone (mostra se a câmera está ligada)."""
        if os.name != 'nt' or not self.hwnd:
            return False
        try:
            s = C.WinDLL('shell32')
            s.Shell_NotifyIconW.argtypes = [W.DWORD, C.POINTER(_NOTIFYICONDATAW)]
            s.Shell_NotifyIconW.restype = W.BOOL
            nid = _NOTIFYICONDATAW()
            nid.cbSize = C.sizeof(_NOTIFYICONDATAW)
            nid.hWnd = self.hwnd
            nid.uID = 1
            nid.uFlags = 0x0004  # NIF_TIP
            nid.szTip = str(text or 'Compasso')[:127]
            return bool(s.Shell_NotifyIconW(1, C.byref(nid)))  # NIM_MODIFY
        except Exception:
            return False

    def show_balloon(self, title, message):
        if os.name != 'nt' or not self.hwnd:
            return False
        try:
            s = C.WinDLL('shell32')
            s.Shell_NotifyIconW.argtypes = [W.DWORD, C.POINTER(_NOTIFYICONDATAW)]
            s.Shell_NotifyIconW.restype = W.BOOL
            nid = _NOTIFYICONDATAW()
            nid.cbSize = C.sizeof(_NOTIFYICONDATAW)
            nid.hWnd = self.hwnd
            nid.uID = 1
            nid.uFlags = 0x0010  # NIF_INFO
            nid.szInfoTitle = str(title or 'Compasso Cognitivo')[:63]
            nid.szInfo = str(message or '')[:255]
            nid.dwInfoFlags = 0x0001  # NIIF_INFO
            return bool(s.Shell_NotifyIconW(1, C.byref(nid)))  # NIM_MODIFY
        except Exception:
            return False

    def _dispatch(self, cmd):
        mapping = {
            self.CMD_SHOW_WIDGET: 'toggle_widget',
            self.CMD_OPEN_PANEL: 'open_panel',
            self.CMD_OPEN_MENTOR: 'open_mentor',
            self.CMD_OPEN_VOICE: 'open_voice',
            self.CMD_OPEN_REPORT: 'open_report',
            self.CMD_TOP_RIGHT: 'reset_top_right',
            self.CMD_TOGGLE_PAUSE: 'toggle_pause',
            self.CMD_PILOT_SURVEY: 'open_pilot_survey',
            self.CMD_TOGGLE_CAMERA: 'toggle_camera',
            self.CMD_SNOOZE_CAMERA: 'snooze_camera',
            self.CMD_QUIT: 'quit',
        }
        act = mapping.get(cmd)
        if act and self.on_action:
            try:
                self.on_action(act)
            except Exception:
                pass


# ---------------------------------------------------------------------------
# Borderless Translucent Alba Desktop Clock Widget
# ---------------------------------------------------------------------------
class DesktopClockWidget:
    """Widget circular translucido Alba preso exclusivamente a Area de Trabalho."""

    def __init__(self, store, port, data_root, icon_path=None, on_shutdown=None):
        self.store = store
        self.port = int(port)
        self.data_root = Path(data_root)
        self.pos_file = self.data_root / 'widget-pos.json'
        self.icon_path = Path(icon_path) if icon_path else None
        self.on_shutdown = on_shutdown

        self.root = None
        self.canvas = None
        self.hwnd = 0
        self._orig_wndproc = None
        self._sub_wndproc_ref = None
        self.desktop_only = True
        self.hands_session = False
        self.hovered = False
        self.current_alpha = ALPHA_REST
        self.target_alpha = ALPHA_REST
        self.hidden_by_user = False
        self._hover_leave_job = None
        self._pulse_until = 0.0
        self._drag_origin = None
        self._closing = False
        self._pending_cmd = None
        self._cmd_lock = threading.Lock()
        self._button_zones = []  # list of (tag, rect, action, label, base_fill, hover_fill, fg, hover_fg)
        self._active_hover_tag = None
        self.tray = None
        self._toast_win = None
        self._toast_hide_job = None
        self._last_toast_alert_id = None
        self._survey_win = None
        self._survey_auto_opened = False
        self._last_pilot_check = 0.0
        # Aparência: 'alba' (padrão) ou 'clock' (relógio clássico)
        try:
            style = self.store._load_setting_json('widget_style', 'alba')
        except Exception:
            style = 'alba'
        self.style = style if style in ('alba', 'clock') else 'alba'
        self.alba = None
        self._say_win = None
        self._say_hide_job = None
        self._last_coaching_id = None
        self._cheer_until = 0.0

    def start_in_thread(self):
        t = threading.Thread(target=self.run, daemon=True, name='CompassoDesktopWidget')
        t.start()
        return t

    def request_command(self, cmd):
        with self._cmd_lock:
            self._pending_cmd = cmd

    def _pop_command(self):
        with self._cmd_lock:
            cmd = self._pending_cmd
            self._pending_cmd = None
            return cmd

    def _open_url(self, qs='panel=1'):
        k = getattr(self.store, 'token', '') or ''
        url = f'http://127.0.0.1:{self.port}/?{qs}' + (f'&k={k}' if k else '')
        threading.Thread(target=lambda: open_app_window(url, self.data_root), daemon=True).start()

    def _update_tray_tip(self, active, paused, cam_en, cam_snooze, cam_meeting):
        monitor = 'acompanhamento pausado' if (active and paused) else ('acompanhando' if active else 'parado')
        if not cam_en:
            cam = 'câmera desligada'
        elif cam_snooze:
            cam = f'câmera pausada ({cam_snooze} min)'
        elif cam_meeting:
            cam = 'câmera pausada (aula/reunião)'
        else:
            cam = 'CÂMERA LIGADA'
        tip = f'Compasso · {monitor} · {cam}'
        if tip != getattr(self, '_last_tray_tip', None) and self.tray:
            if self.tray.set_tip(tip):
                self._last_tray_tip = tip

    def _handle_action(self, action):
        if action == 'open_panel':
            self._open_url('panel=1')
        elif action == 'open_mentor':
            self._open_url('panel=1&open=mentor')
        elif action == 'open_voice':
            self._open_url('panel=1&open=voice')
        elif action == 'open_breathe':
            self._open_url('panel=1&open=breathe')
        elif action == 'open_report':
            self._open_url('panel=1&tab=report')
        elif action == 'toggle_hands':
            self.hands_session = not self.hands_session
            self._redraw_clock()
        elif action == 'toggle_style':
            self.style = 'clock' if self.style == 'alba' else 'alba'
            try:
                with self.store.lock:
                    self.store._save_setting_json('widget_style', self.style)
            except Exception:
                pass
            self.canvas.delete('dial')
            self._draw_face()
            self.canvas.tag_lower('dial')
            if self.hovered:
                self.canvas.itemconfigure('rest_ui', state='hidden')
            self._redraw_clock()
        elif action == 'toggle_pause':
            try:
                if self.store.active:
                    self.store.action('pause', {})
                else:
                    self.store.ensure_autonomous_session(register_startup=False, enable_os_notify=True)
            except Exception:
                pass
            self._redraw_clock()
        elif action == 'toggle_camera':
            try:
                cur_en = bool(self.store.vision_state.get('enabled', False))
                self.store.vision_control({'enabled': not cur_en})
            except Exception:
                pass
            self._redraw_clock()
        elif action == 'snooze_camera':
            try:
                snoozed = int(self.store.vision_daemon_status().get('snoozed_minutes') or 0)
                self.store.vision_control({'snooze_minutes': 0 if snoozed else 60})
                if not snoozed:
                    self.show_balloon('Câmera pausada', 'A câmera volta sozinha em 1 hora. Para retomar antes, use o menu da bandeja.')
            except Exception:
                pass
            self._redraw_clock()
        elif action == 'finish_session':
            try:
                if self.store.active:
                    self.store.action('finish', {})
            except Exception:
                pass
            self._redraw_clock()
        elif action == 'hide_widget':
            self.hidden_by_user = True
            self.hovered = False
            self.target_alpha = ALPHA_REST
            if self.root:
                self.root.withdraw()
        elif action == 'show_widget' or action == 'pulse_widget':
            self.hidden_by_user = False
            if self.root:
                self.root.deiconify()
                self._ensure_on_screen()
                self._pin_desktop()
                self._pulse_until = time.monotonic() + 3.5
                self._set_hover(True)
        elif action == 'toggle_widget':
            if self.hidden_by_user:
                self._handle_action('show_widget')
            else:
                self._handle_action('hide_widget')
        elif action == 'reset_top_right':
            self.hidden_by_user = False
            if self.root:
                self.root.deiconify()
                self._place_top_right(save=True)
                self._pin_desktop()
        elif action == 'open_pilot_survey':
            self._open_pilot_survey_popup(manual=True)
        elif action == 'quit':
            self._shutdown()

    def _shutdown(self):
        if self._closing:
            return
        self._closing = True
        if self.tray:
            self.tray.stop()
        if self.root:
            try:
                self.root.quit()
                self.root.destroy()
            except Exception:
                pass
        if self.on_shutdown:
            threading.Thread(target=self.on_shutdown, daemon=True).start()

    # ----- Window Geometry & Win32 Desktop Layer Pinning -----
    def _default_top_right(self):
        left, top, right, _ = _get_work_area()
        x = max(left + 8, right - WIN_W - 14)
        y = max(top + 8, top + 14)
        return int(x), int(y)

    def _place_top_right(self, save=False):
        x, y = self._default_top_right()
        self.root.geometry(f'{WIN_W}x{WIN_H}+{x}+{y}')
        if save:
            self._save_pos(x, y)

    def _load_pos(self):
        x, y = self._default_top_right()
        if self.pos_file.is_file():
            try:
                p = json.loads(self.pos_file.read_text(encoding='utf-8'))
                wl, wt, wr, wb = _get_work_area()
                px = int(p.get('left', x))
                py = int(p.get('top', y))
                x = min(max(wl - 20, px), wr - WIN_W + 20)
                y = min(max(wt + 4, py), wb - 160)
            except Exception:
                pass
        self.root.geometry(f'{WIN_W}x{WIN_H}+{x}+{y}')

    def _ensure_on_screen(self):
        try:
            wl, wt, wr, wb = _get_work_area()
            x = self.root.winfo_x()
            y = self.root.winfo_y()
            if x < wl - 40 or x > wr - 100 or y < wt - 20 or y > wb - 120:
                self._place_top_right(save=True)
        except Exception:
            pass

    def _save_pos(self, x=None, y=None):
        try:
            self.data_root.mkdir(parents=True, exist_ok=True)
            px = self.root.winfo_x() if x is None else int(x)
            py = self.root.winfo_y() if y is None else int(y)
            self.pos_file.write_text(json.dumps({'left': px, 'top': py}), encoding='utf-8')
        except Exception:
            pass

    def _install_desktop_bottom_hook(self):
        if os.name != 'nt' or not self.hwnd:
            return
        u = C.WinDLL('user32')
        GWLP_WNDPROC = -4
        is_64 = C.sizeof(C.c_void_p) == 8
        set_ptr = u.SetWindowLongPtrW if is_64 else u.SetWindowLongW
        set_ptr.argtypes = [W.HWND, C.c_int, C.c_void_p]
        set_ptr.restype = C.c_void_p
        u.CallWindowProcW.argtypes = [C.c_void_p, W.HWND, W.UINT, W.WPARAM, W.LPARAM]
        u.CallWindowProcW.restype = C.c_ssize_t

        WNDPROC = C.WINFUNCTYPE(C.c_ssize_t, W.HWND, W.UINT, W.WPARAM, W.LPARAM)

        def sub_proc(hwnd, msg, wparam, lparam):
            # WM_WINDOWPOSCHANGING (0x0046): garante Z-order estritamente no fundo da Area de Trabalho
            if self.desktop_only and msg == 0x0046 and lparam:
                wp = _WINDOWPOS.from_address(lparam)
                wp.hwndInsertAfter = W.HWND(1)  # HWND_BOTTOM
                wp.flags = (wp.flags & ~0x0004) | 0x0010  # remove NOZORDER, add NOACTIVATE
            return u.CallWindowProcW(self._orig_wndproc, hwnd, msg, wparam, lparam)

        self._sub_wndproc_ref = WNDPROC(sub_proc)
        self._orig_wndproc = set_ptr(self.hwnd, GWLP_WNDPROC, C.cast(self._sub_wndproc_ref, C.c_void_p))

    def _pin_desktop(self):
        if os.name != 'nt' or not self.hwnd:
            return
        _apply_desktop_exstyle(self.hwnd)
        if self.desktop_only:
            _send_to_desktop_bottom(self.hwnd)

    # ----- Smooth Hover & Rounded Pill Drawing -----
    def _round_rect(self, x1, y1, x2, y2, r, **kwargs):
        pts = [
            x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r,
            x2, y2 - r, x2, y2, x2 - r, y2, x1 + r, y2,
            x1, y2, x1, y2 - r, x1, y1 + r, x1, y1,
        ]
        return self.canvas.create_polygon(pts, smooth=True, **kwargs)

    def _set_hover(self, on):
        if self.hovered == on:
            return
        self.hovered = on
        self.target_alpha = ALPHA_HOVER if on else ALPHA_REST
        state_val = 'normal' if on else 'hidden'
        self.canvas.itemconfigure('hover_ui', state=state_val)
        self.canvas.itemconfigure('rest_ui', state='hidden' if on else 'normal')
        self._animate_alpha()

    def _animate_alpha(self):
        if self._closing or not self.root:
            return
        diff = self.target_alpha - self.current_alpha
        if abs(diff) < 0.02:
            self.current_alpha = self.target_alpha
            try:
                self.root.attributes('-alpha', self.current_alpha)
            except Exception:
                pass
            return
        self.current_alpha += diff * 0.35
        try:
            self.root.attributes('-alpha', self.current_alpha)
        except Exception:
            pass
        self.root.after(24, self._animate_alpha)

    def _build_ui(self):
        self.root = tk.Tk()
        self.root.title('CompassoWidget')
        self.root.overrideredirect(True)
        self.root.configure(bg=TRANSPARENT_KEY)
        try:
            self.root.attributes('-transparentcolor', TRANSPARENT_KEY)
            self.root.attributes('-alpha', ALPHA_REST)
        except Exception:
            pass

        self._load_pos()

        c = tk.Canvas(
            self.root, width=WIN_W, height=WIN_H,
            bg=TRANSPARENT_KEY, highlightthickness=0, bd=0,
        )
        c.pack(fill='both', expand=True)
        self.canvas = c

        # Invisible hover bridge (mantem hover ativo ao mover do relogio para os botoes)
        c.create_rectangle(4, 4, WIN_W - 4, WIN_H - 4, fill='#020304', outline='', stipple='gray12', tags=('hover_ui', 'bridge'))
        # Use transparent hit rectangle instead of stipple: draw with exact bg? No, transparentcolor is click-through on Windows!
        c.delete('bridge')

        self._draw_face()

        # --- Controles revelados suavemente no HOVER ---
        self._build_hover_controls()
        c.itemconfigure('hover_ui', state='hidden')
        c.tag_lower('dial')

        # Eventos de interacao
        c.bind('<Enter>', self._on_enter)
        c.bind('<Leave>', self._on_leave)
        c.bind('<Motion>', self._on_motion)
        c.bind('<ButtonPress-1>', self._on_press)
        c.bind('<B1-Motion>', self._on_drag)
        c.bind('<ButtonRelease-1>', self._on_release)
        c.bind('<Double-Button-1>', self._on_double_click)
        c.bind('<Button-3>', self._on_right_click)

        # Menu de contexto (botao direito sobre o relogio)
        self._ctx_menu = tk.Menu(self.root, tearoff=0, bg='#162523', fg=COL_IVORY, activebackground='#2C4540', activeforeground='#FFFDF8')
        self._ctx_menu.add_command(label='Abrir Painel Completo', command=lambda: self._handle_action('open_panel'))
        self._ctx_menu.add_command(label='✦ Exercícios guiados', command=lambda: self._handle_action('open_mentor'))
        self._ctx_menu.add_command(label='Falar com a Alba', command=lambda: self._handle_action('open_voice'))
        self._ctx_menu.add_command(label='Desempenho & Relatório', command=lambda: self._handle_action('open_report'))
        self._ctx_menu.add_command(label='★ Avaliar piloto (1 hora)', command=lambda: self._handle_action('open_pilot_survey'))
        self._ctx_menu.add_separator()
        self._ctx_menu.add_command(label='Trocar Alba / Relógio', command=lambda: self._handle_action('toggle_style'))
        self._ctx_menu.add_command(label='Alternar Hora Local / Sessão', command=lambda: self._handle_action('toggle_hands'))
        self._ctx_menu.add_command(label='Ligar / Desligar Câmera Contínua', command=lambda: self._handle_action('toggle_camera'))
        self._ctx_menu.add_command(label='Reposicionar no canto superior direito', command=lambda: self._handle_action('reset_top_right'))
        self._ctx_menu.add_command(label='Pausar / Retomar', command=lambda: self._handle_action('toggle_pause'))
        self._ctx_menu.add_separator()
        self._ctx_menu.add_command(label='Ocultar para a bandeja', command=lambda: self._handle_action('hide_widget'))
        self._ctx_menu.add_command(label='Encerrar Compasso', command=lambda: self._handle_action('quit'))

        self.root.update_idletasks()
        self.hwnd = int(self.root.winfo_id())
        if os.name == 'nt':
            # Em tkinter overrideredirect, GetParent retorna o top-level HWND real
            parent = C.WinDLL('user32').GetParent(self.hwnd)
            if parent:
                self.hwnd = int(parent)
            self._pin_desktop()
            self._install_desktop_bottom_hook()

    # ----- Mostrador: Alba (padrão) ou relógio clássico -----
    def _draw_face(self):
        if self.style == 'clock':
            self._draw_clock_face()
        else:
            self._draw_alba_face()

    def _draw_alba_face(self):
        c = self.canvas
        self.alba = AlbaFigure(c, DIAL_CX, DIAL_CY + 2, 62, tag='alba_fig', extra_tags=('dial',))
        # Etiqueta discreta com o tempo da sessão (some quando os controles aparecem)
        self._round_rect(DIAL_CX - 62, 152, DIAL_CX + 62, 174, 11, fill=COL_PILL_BG, outline=COL_PILL_BORDER, width=1, tags=('dial', 'rest_ui'))
        self._alba_dot = c.create_oval(DIAL_CX - 52, 160, DIAL_CX - 46, 166, fill=COL_MUTED, outline='', tags=('dial', 'rest_ui'))
        self._alba_label = c.create_text(DIAL_CX + 4, 163, text='Clique 2x para abrir', fill=COL_IVORY, font=('Segoe UI', 8, 'bold'), tags=('dial', 'rest_ui'))

    def _draw_clock_face(self):
        c = self.canvas
        self.alba = None
        cx, cy, r = DIAL_CX, DIAL_CY, DIAL_R
        c.create_oval(cx - r, cy - r, cx + r, cy + r, fill=COL_BEZEL, outline=COL_RIM_OUTER, width=1.6, tags=('dial',))
        c.create_oval(cx - r + 5, cy - r + 5, cx + r - 5, cy + r - 5, fill=COL_DIAL_BG, outline='#4D5C54', width=1, tags=('dial',))
        # Suave reflexo de vidro curvado na metade superior
        c.create_arc(cx - r + 9, cy - r + 9, cx + r - 9, cy + r - 12, start=14, extent=152, style='chord', fill=COL_SHEEN, outline='', tags=('dial',))
        # Trilha circular sutil
        c.create_oval(cx - r + 10, cy - r + 10, cx + r - 10, cy + r - 10, outline='#28403C', width=2, tags=('dial',))
        # Arco dourado de progresso
        self._progress_arc = c.create_arc(
            cx - r + 10, cy - r + 10, cx + r - 10, cy + r - 10,
            start=90, extent=-45, style='arc', outline=COL_GOLD, width=2.4, tags=('dial',),
        )

        # 60 marcadores do relogio
        for i in range(60):
            if i % 15 == 0:
                continue
            is_hr = (i % 5 == 0)
            ang = math.radians(i * 6 - 90)
            r_out = r - 12
            r_in = r - (18.5 if is_hr else 15)
            c.create_line(
                cx + r_in * math.cos(ang), cy + r_in * math.sin(ang),
                cx + r_out * math.cos(ang), cy + r_out * math.sin(ang),
                fill=COL_GOLD if is_hr else '#52645E', width=1.5 if is_hr else 1, capstyle='round', tags=('dial',),
            )

        # Numeros 12, 3, 6, 9
        num_font = ('Segoe UI', 9, 'bold')
        c.create_text(cx, cy - r + 19, text='12', fill=COL_IVORY, font=num_font, tags=('dial',))
        c.create_text(cx, cy + r - 18, text='6', fill=COL_IVORY, font=num_font, tags=('dial',))
        c.create_text(cx - r + 19, cy, text='9', fill=COL_IVORY, font=num_font, tags=('dial',))
        c.create_text(cx + r - 19, cy, text='3', fill=COL_IVORY, font=num_font, tags=('dial',))

        # Marca Compasso + submodo
        c.create_oval(cx - 5, cy - 39, cx + 5, cy - 29, outline=COL_GOLD, width=1.1, tags=('dial',))
        c.create_oval(cx - 2, cy - 36, cx + 2, cy - 32, fill=COL_CORAL, outline='', tags=('dial',))
        c.create_text(cx, cy - 21, text='compasso.', fill=COL_IVORY, font=('Segoe UI', 8, 'bold'), tags=('dial',))
        self._txt_submode = c.create_text(cx, cy - 11, text='HORA LOCAL', fill=COL_MUTED, font=('Consolas', 6, 'bold'), tags=('dial',))

        # Hora digital + status IA
        self._txt_digital = c.create_text(cx, cy + 25, text='--:--', fill=COL_IVORY, font=('Consolas', 9, 'bold'), tags=('dial',))
        self._txt_status = c.create_text(cx, cy + 36, text='IA ATIVA', fill=COL_MINT, font=('Consolas', 6, 'bold'), tags=('dial',))

        # Ponteiros analogicos
        self._hand_hour = c.create_line(cx, cy, cx, cy - 28, fill=COL_IVORY, width=3.2, capstyle='round', tags=('dial',))
        self._hand_min = c.create_line(cx, cy, cx, cy - 42, fill=COL_GOLD, width=2.2, capstyle='round', tags=('dial',))
        self._hand_sec = c.create_line(cx, cy, cx, cy - 48, fill=COL_CORAL, width=1.2, capstyle='round', tags=('dial',))
        c.create_oval(cx - 4.5, cy - 4.5, cx + 4.5, cy + 4.5, fill=COL_BEZEL, outline=COL_GOLD, width=1.2, tags=('dial',))
        c.create_oval(cx - 2, cy - 2, cx + 2, cy + 2, fill=COL_CORAL, outline='', tags=('dial',))

    def _add_circle_btn(self, cx, cy, rad, symbol, action, bg=COL_PILL_BG, hover_bg=COL_CORAL, fg=COL_GOLD, hover_fg='#152523', outline=COL_PILL_BORDER):
        tag = f'btn_{action}'
        oval_id = self.canvas.create_oval(
            cx - rad, cy - rad, cx + rad, cy + rad,
            fill=bg, outline=outline, width=1.1, tags=('hover_ui', tag),
        )
        txt_id = self.canvas.create_text(cx, cy, text=symbol, fill=fg, font=('Segoe UI', 9, 'bold'), tags=('hover_ui', tag))
        self._button_zones.append({
            'tag': tag, 'oval': oval_id, 'txt': txt_id,
            'rect': (cx - rad, cy - rad, cx + rad, cy + rad),
            'action': action, 'bg': bg, 'hover_bg': hover_bg, 'fg': fg, 'hover_fg': hover_fg,
        })

    def _add_pill_btn(self, x1, y1, x2, y2, label, action, bg=COL_BTN_BG, hover_bg=COL_BTN_HOVER, fg=COL_IVORY, hover_fg=COL_BTN_HOVER_FG, outline='#4A5B54'):
        tag = f'btn_{action}'
        bg_id = self._round_rect(x1, y1, x2, y2, 10, fill=bg, outline=outline, width=0.9, tags=('hover_ui', tag))
        txt_id = self.canvas.create_text((x1 + x2) / 2, (y1 + y2) / 2, text=label, fill=fg, font=('Segoe UI', 8, 'bold'), tags=('hover_ui', tag))
        self._button_zones.append({
            'tag': tag, 'oval': bg_id, 'txt': txt_id,
            'rect': (x1, y1, x2, y2),
            'action': action, 'bg': bg, 'hover_bg': hover_bg, 'fg': fg, 'hover_fg': hover_fg,
        })
        return txt_id

    def _build_hover_controls(self):
        c = self.canvas
        # 3 botoes orbitais ao lado direito do mostrador
        self._add_circle_btn(232, 34, 12, '✕', 'hide_widget', bg='#2A1B1E', hover_bg='#EF4444', fg=COL_ROSE, hover_fg='#FFFFFF', outline='#7F3F44')
        self._add_circle_btn(244, 78, 12, '↗', 'open_panel')
        self._add_circle_btn(234, 122, 12, '⇄', 'toggle_hands')

        # Pilula de status ao vivo
        self._round_rect(42, 162, 254, 186, 11, fill=COL_PILL_BG, outline=COL_PILL_BORDER, width=1, tags=('hover_ui',))
        self._whisper_dot = c.create_oval(54, 171, 61, 178, fill=COL_MINT, outline='', tags=('hover_ui',))
        self._txt_whisper = c.create_text(156, 174, text='Automático · gerando feedback', fill=COL_IVORY, font=('Segoe UI', 8, 'bold'), tags=('hover_ui',))

        # Linha 1: Funcoes principais da aplicacao (1 clique)
        self._round_rect(10, 194, 286, 230, 14, fill=COL_PILL_BG, outline=COL_PILL_BORDER, width=1, tags=('hover_ui',))
        self._add_pill_btn(16, 200, 86, 224, 'Exercícios', 'open_mentor')
        self._add_pill_btn(90, 200, 138, 224, 'Voz', 'open_voice')
        self._add_pill_btn(142, 200, 206, 224, 'Respirar', 'open_breathe')
        self._add_pill_btn(210, 200, 280, 224, 'Relatório', 'open_report')

        # Linha 2: Controle rapido (com 1-clique para Câmera contínua)
        self._round_rect(10, 236, 286, 268, 13, fill=COL_PILL_BG, outline='#555D56', width=0.9, tags=('hover_ui',))
        self._add_pill_btn(14, 241, 66, 263, 'Painel', 'open_panel', bg=COL_PILL_BG, outline='')
        self._cam_btn_txt = self._add_pill_btn(68, 241, 126, 263, 'Câm ●', 'toggle_camera', bg=COL_PILL_BG, fg=COL_MINT, outline='')
        self._pause_btn_txt = self._add_pill_btn(128, 241, 184, 263, 'Pausar', 'toggle_pause', bg=COL_PILL_BG, outline='')
        self._add_pill_btn(186, 241, 236, 263, 'Salvar', 'finish_session', bg=COL_PILL_BG, outline='')
        self._add_pill_btn(238, 241, 282, 263, 'Sair', 'quit', bg=COL_PILL_BG, hover_bg='#EF4444', fg=COL_ROSE, hover_fg='#FFFFFF', outline='')

    def _hit_button(self, x, y):
        if not self.hovered:
            return None
        for bz in self._button_zones:
            x1, y1, x2, y2 = bz['rect']
            if x1 <= x <= x2 and y1 <= y <= y2:
                return bz
        return None

    def _highlight_button(self, bz):
        tag = bz['tag'] if bz else None
        if tag == self._active_hover_tag:
            return
        self._active_hover_tag = tag
        for item in self._button_zones:
            is_cur = (item['tag'] == tag)
            self.canvas.itemconfigure(item['oval'], fill=item['hover_bg'] if is_cur else item['bg'])
            self.canvas.itemconfigure(item['txt'], fill=item['hover_fg'] if is_cur else item['fg'])
        self.canvas.configure(cursor='hand2' if bz else 'fleur')

    def show_balloon(self, title, message):
        return self.tray.show_balloon(title, message) if self.tray else False

    # ----- Native Floating Alert Accuracy Card (Acertou / Errou) -----
    def _close_alert_toast(self):
        if self._toast_hide_job and self.root:
            try:
                self.root.after_cancel(self._toast_hide_job)
            except Exception:
                pass
            self._toast_hide_job = None
        if self._toast_win:
            try:
                self._toast_win.destroy()
            except Exception:
                pass
            self._toast_win = None

    def _show_alert_feedback_toast(self, alert):
        if self._closing or not self.root or not isinstance(alert, dict):
            return
        self._close_alert_toast()
        aid = str(alert.get('id') or '')
        self._last_toast_alert_id = aid
        title = str(alert.get('title') or 'Compasso · Análise')[:90]
        message = str(alert.get('message') or '')[:220]
        protocol = str(alert.get('protocol') or 'general')

        win = tk.Toplevel(self.root)
        win.overrideredirect(True)
        win.configure(bg='#2E4742')
        try:
            win.attributes('-topmost', True)
            win.attributes('-alpha', 0.96)
        except Exception:
            pass
        self._toast_win = win

        card = tk.Frame(win, bg='#142321', padx=14, pady=12)
        card.pack(fill='both', expand=True, padx=1, pady=1)

        head = tk.Frame(card, bg='#142321')
        head.pack(fill='x')
        tk.Label(
            head, text='ALBA · COMPASSO',
            bg='#142321', fg=COL_GOLD, font=('Consolas', 7, 'bold'),
        ).pack(side='left')
        close_btn = tk.Button(
            head, text='✕', command=lambda: self._dismiss_toast_alert(aid),
            bg='#142321', fg=COL_MUTED, activeforeground=COL_IVORY, activebackground='#223632',
            bd=0, highlightthickness=0, cursor='hand2', font=('Segoe UI', 8, 'bold'), padx=4,
        )
        close_btn.pack(side='right')

        tk.Label(
            card, text=title, bg='#142321', fg=COL_IVORY,
            font=('Segoe UI', 10, 'bold'), anchor='w', justify='left', wraplength=316,
        ).pack(fill='x', pady=(5, 2))
        if message:
            tk.Label(
                card, text=message, bg='#142321', fg=COL_MUTED,
                font=('Segoe UI', 8.5), anchor='w', justify='left', wraplength=316,
            ).pack(fill='x', pady=(0, 8))

        status_lbl = tk.Label(
            card, text='Fez sentido pra você?', bg='#142321', fg=COL_GOLD,
            font=('Segoe UI', 9, 'bold'), anchor='w',
        )
        status_lbl.pack(fill='x', pady=(0, 6))

        btn_row = tk.Frame(card, bg='#142321')
        btn_row.pack(fill='x')

        def send_vote(accurate):
            try:
                self.store.record_alert_feedback({
                    'alert_id': aid,
                    'protocol': protocol,
                    'title': title,
                    'message': message,
                    'accurate': accurate,
                    'source': 'desktop_toast',
                })
            except Exception:
                pass
            for child in btn_row.winfo_children():
                child.configure(state='disabled')
            status_lbl.configure(
                text='Valeu! Vou lembrar disso.' if accurate else 'Foi mal! Vou ajustar pra errar menos.',
                fg=COL_MINT if accurate else COL_CORAL,
            )
            if self._toast_hide_job and self.root:
                try:
                    self.root.after_cancel(self._toast_hide_job)
                except Exception:
                    pass
            self._toast_hide_job = self.root.after(1500, self._close_alert_toast)

        tk.Button(
            btn_row, text='👍 Fez sentido', command=lambda: send_vote(True),
            bg='#21473B', fg='#E6FFF4', activebackground='#2F6655', activeforeground='#FFFFFF',
            relief='flat', bd=0, padx=12, pady=6, cursor='hand2', font=('Segoe UI', 8.5, 'bold'),
        ).pack(side='left', expand=True, fill='x', padx=(0, 6))
        tk.Button(
            btn_row, text='👎 Não fez', command=lambda: send_vote(False),
            bg='#3D2427', fg='#FFE0E2', activebackground='#5A3136', activeforeground='#FFFFFF',
            relief='flat', bd=0, padx=12, pady=6, cursor='hand2', font=('Segoe UI', 8.5, 'bold'),
        ).pack(side='left', expand=True, fill='x')

        win.update_idletasks()
        w = max(348, win.winfo_reqwidth())
        h = win.winfo_reqheight()
        _, _, wr, wb = _get_work_area()
        x = max(12, wr - w - 18)
        y = max(12, wb - h - 18)
        win.geometry(f'{w}x{h}+{x}+{y}')
        if os.name == 'nt':
            try:
                u = C.WinDLL('user32')
                hwnd_t = int(win.winfo_id())
                parent = u.GetParent(hwnd_t)
                if parent:
                    hwnd_t = int(parent)
                ex = u.GetWindowLongW(hwnd_t, -20)
                # WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE (nunca rouba o foco do teclado)
                u.SetWindowLongW(hwnd_t, -20, ex | 0x00000080 | 0x08000000)
            except Exception:
                pass
        self._toast_hide_job = self.root.after(28000, self._close_alert_toast)

    def _dismiss_toast_alert(self, aid):
        try:
            self.store.dismiss_pending_alert_feedback(aid)
        except Exception:
            pass
        self._close_alert_toast()

    # ----- Native 1-Hour Post-Install Pilot Survey Pop-up -----
    def _close_pilot_survey(self):
        if self._survey_win:
            try:
                self._survey_win.destroy()
            except Exception:
                pass
            self._survey_win = None

    def _open_pilot_survey_popup(self, manual=False):
        if self._closing or not self.root:
            return
        if self._survey_win is not None:
            try:
                self._survey_win.deiconify()
                self._survey_win.lift()
                return
            except Exception:
                self._survey_win = None
        if not manual:
            self._survey_auto_opened = True
            try:
                self.store.record_pilot_survey({'action': 'shown'})
            except Exception:
                pass

        win = tk.Toplevel(self.root)
        win.title('Compasso · Avaliação da Fase de Testes')
        win.configure(bg='#142321')
        win.resizable(False, False)
        try:
            win.attributes('-topmost', True)
        except Exception:
            pass
        win.protocol('WM_DELETE_WINDOW', self._close_pilot_survey)
        self._survey_win = win

        outer = tk.Frame(win, bg='#142321', padx=20, pady=18)
        outer.pack(fill='both', expand=True)

        tk.Label(
            outer, text='COMPASSO 4.2 PRO · FASE DE TESTES',
            bg='#142321', fg=COL_CORAL, font=('Consolas', 8, 'bold'), anchor='w',
        ).pack(fill='x')
        tk.Label(
            outer, text='Como foi sua 1ª hora com o Compasso?',
            bg='#142321', fg=COL_IVORY, font=('Segoe UI', 13, 'bold'), anchor='w',
        ).pack(fill='x', pady=(4, 2))
        tk.Label(
            outer,
            text='Sua opinião nos ajuda a validar a precisão dos alertas e o conforto do aplicativo.',
            bg='#142321', fg=COL_MUTED, font=('Segoe UI', 9), anchor='w', justify='left', wraplength=390,
        ).pack(fill='x', pady=(0, 12))

        vars_map = {
            'rating': tk.IntVar(value=5),
            'usefulness': tk.IntVar(value=5),
            'intrusiveness': tk.IntVar(value=5),
        }

        def add_scale(label_text, key, low_hint, high_hint):
            box = tk.Frame(outer, bg='#1B2E2B', padx=12, pady=8, highlightbackground='#37504A', highlightthickness=1)
            box.pack(fill='x', pady=(0, 8))
            tk.Label(box, text=label_text, bg='#1B2E2B', fg=COL_IVORY, font=('Segoe UI', 9, 'bold'), anchor='w').pack(fill='x')
            row = tk.Frame(box, bg='#1B2E2B')
            row.pack(fill='x', pady=(6, 2))
            btns = {}

            def pick(val):
                vars_map[key].set(val)
                for v, b in btns.items():
                    if v == val:
                        b.configure(bg=COL_GOLD, fg='#142321')
                    else:
                        b.configure(bg='#243B37', fg=COL_IVORY)

            for v in range(1, 6):
                b = tk.Button(
                    row, text=str(v), command=lambda val=v: pick(val),
                    bg='#243B37', fg=COL_IVORY, activebackground=COL_GOLD, activeforeground='#142321',
                    relief='flat', bd=0, width=4, pady=4, cursor='hand2', font=('Segoe UI', 9, 'bold'),
                )
                b.pack(side='left', padx=(0, 6))
                btns[v] = b
            pick(vars_map[key].get())
            hints = tk.Frame(box, bg='#1B2E2B')
            hints.pack(fill='x', pady=(3, 0))
            tk.Label(hints, text=f'1 · {low_hint}', bg='#1B2E2B', fg=COL_MUTED, font=('Segoe UI', 7.5)).pack(side='left')
            tk.Label(hints, text=f'5 · {high_hint}', bg='#1B2E2B', fg=COL_MUTED, font=('Segoe UI', 7.5)).pack(side='right')

        add_scale('1. Nota geral da experiência', 'rating', 'Fraca', 'Excelente')
        add_scale('2. Os alertas acertaram e ajudaram no foco?', 'usefulness', 'Pouco', 'Muito úteis')
        add_scale('3. O app foi discreto (pouco invasivo)?', 'intrusiveness', 'Invasivo', 'Super discreto')

        tk.Label(
            outer, text='Comentário ou sugestão (opcional):',
            bg='#142321', fg=COL_GOLD, font=('Segoe UI', 8.5, 'bold'), anchor='w',
        ).pack(fill='x', pady=(4, 4))
        comment_box = tk.Text(
            outer, height=3, width=48, bg='#0F1B19', fg=COL_IVORY, insertbackground=COL_GOLD,
            relief='flat', bd=0, highlightbackground='#3E5953', highlightthickness=1,
            font=('Segoe UI', 9), wrap='word', padx=8, pady=6,
        )
        comment_box.pack(fill='x', pady=(0, 8))

        feedback_lbl = tk.Label(outer, text='', bg='#142321', fg=COL_MINT, font=('Segoe UI', 8.5, 'bold'), anchor='w')
        feedback_lbl.pack(fill='x', pady=(0, 6))

        actions = tk.Frame(outer, bg='#142321')
        actions.pack(fill='x')

        def do_submit():
            txt = comment_box.get('1.0', 'end').strip()
            try:
                self.store.record_pilot_survey({
                    'action': 'submit',
                    'rating': vars_map['rating'].get(),
                    'usefulness': vars_map['usefulness'].get(),
                    'intrusiveness': vars_map['intrusiveness'].get(),
                    'accuracy_perception': vars_map['usefulness'].get(),
                    'comment': txt,
                })
                feedback_lbl.configure(text='✓ Obrigado! Sua avaliação de 1 hora foi registrada.', fg=COL_MINT)
                self.root.after(1400, self._close_pilot_survey)
            except Exception as err:
                feedback_lbl.configure(text=f'Erro: {err}', fg=COL_ROSE)

        def do_snooze():
            try:
                self.store.record_pilot_survey({'action': 'snooze'})
            except Exception:
                pass
            self._survey_auto_opened = False
            self._close_pilot_survey()

        def do_dismiss():
            try:
                self.store.record_pilot_survey({'action': 'dismiss'})
            except Exception:
                pass
            self._close_pilot_survey()

        tk.Button(
            actions, text='Enviar avaliação', command=do_submit,
            bg='#FBF0DE', fg='#142321', activebackground=COL_GOLD, activeforeground='#142321',
            relief='flat', bd=0, padx=14, pady=7, cursor='hand2', font=('Segoe UI', 9, 'bold'),
        ).pack(side='left', padx=(0, 8))
        tk.Button(
            actions, text='Lembrar depois', command=do_snooze,
            bg='#223632', fg=COL_IVORY, activebackground='#2F4A44', activeforeground='#FFFFFF',
            relief='flat', bd=0, padx=10, pady=7, cursor='hand2', font=('Segoe UI', 8.5),
        ).pack(side='left', padx=(0, 6))
        tk.Button(
            actions, text='Agora não', command=do_dismiss,
            bg='#142321', fg=COL_MUTED, activebackground='#223632', activeforeground=COL_IVORY,
            relief='flat', bd=0, padx=8, pady=7, cursor='hand2', font=('Segoe UI', 8.5),
        ).pack(side='right')

        win.update_idletasks()
        w = max(430, win.winfo_reqwidth())
        h = win.winfo_reqheight()
        wl, wt, wr, wb = _get_work_area()
        x = wl + max(20, (wr - wl - w) // 2)
        y = wt + max(20, (wb - wt - h) // 2)
        win.geometry(f'{w}x{h}+{x}+{y}')
        win.lift()

    def _check_pilot_feedback(self):
        if self._closing or not self.root:
            return
        try:
            with self.store.lock:
                pend = dict(self.store.pending_alert_feedback) if self.store.pending_alert_feedback else None
            if pend and pend.get('id') and pend.get('id') != self._last_toast_alert_id:
                self._show_alert_feedback_toast(pend)
        except Exception:
            pass

        now_m = time.monotonic()
        if now_m - self._last_pilot_check >= 10.0:
            self._last_pilot_check = now_m
            try:
                pf = self.store.pilot_feedback_status()
                if pf.get('survey_due') and not self._survey_auto_opened and self._survey_win is None:
                    self._open_pilot_survey_popup(manual=False)
            except Exception:
                pass

    def _on_enter(self, _ev):
        if self._hover_leave_job:
            self.root.after_cancel(self._hover_leave_job)
            self._hover_leave_job = None
        self._set_hover(True)
        self._hover_leave_job = self.root.after(300, self._check_leave)

    def _on_leave(self, _ev):
        if self._hover_leave_job:
            self.root.after_cancel(self._hover_leave_job)
        self._hover_leave_job = self.root.after(260, self._check_leave)

    def _check_leave(self):
        self._hover_leave_job = None
        if not self.root or self._closing:
            return
        if time.monotonic() < self._pulse_until:
            self._hover_leave_job = self.root.after(400, self._check_leave)
            return
        px = self.root.winfo_pointerx()
        py = self.root.winfo_pointery()
        wx = self.root.winfo_rootx()
        wy = self.root.winfo_rooty()
        inside = (wx - 6 <= px <= wx + WIN_W + 6) and (wy - 6 <= py <= wy + WIN_H + 6)
        if not inside:
            self._highlight_button(None)
            self._set_hover(False)
        elif self.hovered:
            self._hover_leave_job = self.root.after(280, self._check_leave)

    def _on_motion(self, ev):
        if not self.hovered:
            self._set_hover(True)
        self._highlight_button(self._hit_button(ev.x, ev.y))

    def _on_press(self, ev):
        bz = self._hit_button(ev.x, ev.y)
        if bz:
            self._drag_origin = None
            self._handle_action(bz['action'])
            return
        self._drag_origin = (ev.x_root - self.root.winfo_x(), ev.y_root - self.root.winfo_y())

    def _on_drag(self, ev):
        if not self._drag_origin:
            return
        nx = ev.x_root - self._drag_origin[0]
        ny = ev.y_root - self._drag_origin[1]
        self.root.geometry(f'{WIN_W}x{WIN_H}+{nx}+{ny}')

    def _on_release(self, _ev):
        if self._drag_origin:
            self._drag_origin = None
            self._save_pos()
            self._pin_desktop()

    def _on_double_click(self, ev):
        if self._hit_button(ev.x, ev.y):
            return
        self._handle_action('open_panel' if self.style == 'alba' else 'toggle_hands')

    def _on_right_click(self, ev):
        try:
            self._ctx_menu.tk_popup(ev.x_root, ev.y_root)
        finally:
            self._ctx_menu.grab_release()

    # ----- Clock & Live Store Updates -----
    def _set_hand(self, item_id, angle_deg, length, tail=8):
        rad = math.radians(angle_deg - 90.0)
        x1 = DIAL_CX - tail * math.cos(rad)
        y1 = DIAL_CY - tail * math.sin(rad)
        x2 = DIAL_CX + length * math.cos(rad)
        y2 = DIAL_CY + length * math.sin(rad)
        self.canvas.coords(item_id, x1, y1, x2, y2)

    def _redraw_clock(self):
        if self._closing or not self.canvas:
            return
        now = D.datetime.now()
        try:
            with self.store.lock:
                active = bool(self.store.active)
                paused = bool(self.store.paused)
                live = dict(self.store.live or {})
                elapsed = float(
                    self.store.db.execute(
                        'SELECT COALESCE(SUM(seconds),0) FROM samples WHERE session_id=?',
                        (self.store.active,),
                    ).fetchone()[0]
                ) if self.store.active else 0.0
                goal_row = self.store.db.execute(
                    'SELECT goal FROM sessions WHERE id=?', (self.store.active,)
                ).fetchone() if self.store.active else None
                goal = float(goal_row[0]) if goal_row and goal_row[0] else 0.0
                vd_st = self.store.vision_daemon_status() if hasattr(self.store, 'vision_daemon_status') else {}
        except Exception:
            active, paused, live, elapsed, goal, vd_st = False, False, {}, 0.0, 0.0, {}

        cam_en = bool(vd_st.get('enabled'))
        cam_alive = bool(vd_st.get('worker_alive')) and vd_st.get('status') in ('tracking', 'searching')
        cam_meeting = bool(vd_st.get('meeting_paused'))
        cam_snooze = int(vd_st.get('snoozed_minutes') or 0)
        self._update_tray_tip(active, paused, cam_en, cam_snooze, cam_meeting)
        if hasattr(self, '_cam_btn_txt'):
            if cam_snooze and cam_en:
                self.canvas.itemconfigure(self._cam_btn_txt, text=f'Câm {cam_snooze}m', fill=COL_AMBER)
            elif cam_meeting and cam_en:
                self.canvas.itemconfigure(self._cam_btn_txt, text='Câm ⏸', fill=COL_AMBER)
            elif cam_en:
                self.canvas.itemconfigure(self._cam_btn_txt, text='Câm ●', fill=COL_MINT if cam_alive else COL_GOLD)
            else:
                self.canvas.itemconfigure(self._cam_btn_txt, text='Câm ○', fill=COL_MUTED)

        if not active:
            self.canvas.itemconfigure(self._pause_btn_txt, text='Ativar')
        else:
            self.canvas.itemconfigure(self._pause_btn_txt, text='Retomar' if paused else 'Pausar')
        if self.style == 'alba':
            self._redraw_alba(active, paused, live, elapsed, now)
            return

        if self.hands_session:
            sec = elapsed % 60.0
            minute = (elapsed / 60.0) % 60.0
            hour = (elapsed / 3600.0) % 12.0
            self.canvas.itemconfigure(self._txt_submode, text='DURAÇÃO')
            s_int = int(elapsed)
            self.canvas.itemconfigure(
                self._txt_digital,
                text=f'{s_int // 3600:02d}:{(s_int // 60) % 60:02d}:{s_int % 60:02d}',
            )
        else:
            sec = now.second + now.microsecond / 1_000_000.0
            minute = now.minute + sec / 60.0
            hour = (now.hour % 12) + minute / 60.0
            self.canvas.itemconfigure(self._txt_submode, text='HORA LOCAL')
            self.canvas.itemconfigure(self._txt_digital, text=now.strftime('%H:%M'))

        self._set_hand(self._hand_hour, hour * 30.0, 29, tail=6)
        self._set_hand(self._hand_min, minute * 6.0, 42, tail=8)
        self._set_hand(self._hand_sec, sec * 6.0, 48, tail=11)

        if not active:
            self.canvas.itemconfigure(self._txt_status, text='AGUARDANDO', fill=COL_MUTED)
            self.canvas.itemconfigure(self._pause_btn_txt, text='Ativar')
            self.canvas.itemconfigure(self._whisper_dot, fill=COL_MUTED)
            self.canvas.itemconfigure(self._txt_whisper, text='Pronta · clique em Ativar')
            self.canvas.itemconfigure(self._progress_arc, extent=0)
        elif paused:
            self.canvas.itemconfigure(self._txt_status, text='PAUSADA', fill=COL_AMBER)
            self.canvas.itemconfigure(self._pause_btn_txt, text='Retomar')
            self.canvas.itemconfigure(self._whisper_dot, fill=COL_AMBER)
            self.canvas.itemconfigure(self._txt_whisper, text='Monitoramento pausado')
        else:
            if cam_alive:
                self.canvas.itemconfigure(self._txt_status, text='IA + CÂM', fill=COL_MINT)
            elif cam_meeting and cam_en:
                self.canvas.itemconfigure(self._txt_status, text='REUNIÃO', fill=COL_AMBER)
            else:
                self.canvas.itemconfigure(self._txt_status, text='IA ATIVA', fill=COL_MINT)
            self.canvas.itemconfigure(self._pause_btn_txt, text='Pausar')
            app_name = str(live.get('app') or '').strip()
            idle_s = float(live.get('idle') or 0)
            if idle_s >= 60:
                self.canvas.itemconfigure(self._whisper_dot, fill=COL_MUTED)
                self.canvas.itemconfigure(self._txt_whisper, text='Ausente do computador')
            elif not app_name or app_name.lower() in ('compasso', 'windows / protegido'):
                self.canvas.itemconfigure(self._whisper_dot, fill=COL_MINT)
                self.canvas.itemconfigure(self._txt_whisper, text='Automático · gerando feedback')
            else:
                short_app = app_name if len(app_name) <= 18 else app_name[:16] + '…'
                self.canvas.itemconfigure(self._whisper_dot, fill=COL_MINT)
                self.canvas.itemconfigure(self._txt_whisper, text=f'Em ritmo · {short_app}')
            ratio = (elapsed / (goal * 60.0)) if goal > 0 else max(0.08, ((elapsed / 60.0) % 60.0) / 60.0)
            self.canvas.itemconfigure(self._progress_arc, extent=-min(358.0, max(6.0, ratio * 360.0)))

    def _redraw_alba(self, active, paused, live, elapsed, now):
        if not self.alba:
            return
        try:
            with self.store.lock:
                category = self.store.live_category() if active else None
        except Exception:
            category = None
        idle_s = float(live.get('idle') or 0)
        mood, needle = state_for(active, paused, category, idle_s, cheering=time.monotonic() < self._cheer_until)
        self.alba.set_state(mood, needle)

        # Sussurro dos controles (aparece no hover)
        app_name = str(live.get('app') or '').strip()
        short_app = app_name if len(app_name) <= 18 else app_name[:16] + '…'
        if not active:
            whisper, dot = 'Pronta · clique em Ativar', COL_MUTED
        elif paused:
            whisper, dot = 'Pausado', COL_AMBER
        elif idle_s >= 60:
            whisper, dot = 'Ausente do computador', COL_MUTED
        elif category == 'distraction':
            whisper, dot = f'Desviou · {short_app}' if short_app else 'Desviou do foco', COL_ROSE
        elif short_app and short_app.lower() not in ('compasso', 'windows / protegido'):
            whisper, dot = f'No foco · {short_app}', COL_MINT
        else:
            whisper, dot = 'Acompanhando seu ritmo', COL_MINT
        self.canvas.itemconfigure(self._whisper_dot, fill=dot)
        self.canvas.itemconfigure(self._txt_whisper, text=whisper)

        # Etiqueta de repouso: tempo da sessão (ou hora local)
        if self.hands_session or not active:
            label = now.strftime('%H:%M') if active else 'Clique 2x para abrir'
        else:
            s_int = int(elapsed)
            h, m, sec = s_int // 3600, (s_int // 60) % 60, s_int % 60
            label = (f'{h}:{m:02d}:{sec:02d}' if h else f'{m}:{sec:02d}') + (' · pausado' if paused else '')
        self.canvas.itemconfigure(self._alba_label, text=label)
        self.canvas.itemconfigure(self._alba_dot, fill=dot)

    def _animate_face(self):
        if self._closing or not self.root:
            return
        if self.alba and not self.hidden_by_user:
            try:
                self.alba.animated = not self.hovered
                self.alba.animate()
            except Exception:
                pass
        self.root.after(50, self._animate_face)

    # ----- Balão da Alba (recados curtos, somem sozinhos) -----
    def _close_say(self):
        if self._say_hide_job and self.root:
            try:
                self.root.after_cancel(self._say_hide_job)
            except Exception:
                pass
        self._say_hide_job = None
        if self._say_win:
            try:
                self._say_win.destroy()
            except Exception:
                pass
        self._say_win = None

    def _alba_say(self, text, mood='happy', seconds=9):
        if self._closing or not self.root or self.hidden_by_user or not text:
            return
        self._close_say()
        win = tk.Toplevel(self.root)
        win.overrideredirect(True)
        bubble_bg = '#FBF0DE'
        win.configure(bg='#D9C2A0')
        try:
            win.attributes('-topmost', True)
            win.attributes('-alpha', 0.97)
        except Exception:
            pass
        frame = tk.Frame(win, bg=bubble_bg, padx=10, pady=8)
        frame.pack(fill='both', expand=True, padx=1, pady=1)
        face = tk.Canvas(frame, width=40, height=42, bg=bubble_bg, highlightthickness=0, bd=0)
        face.pack(side='left', anchor='n', padx=(0, 8))
        fig = AlbaFigure(face, 20, 23, 16, tag='face')
        fig.animated = False
        fig.set_state(mood, -30.0 if mood == 'worried' else 0.0)
        fig.needle = fig.needle_target
        fig.animate()
        tk.Label(
            frame, text=str(text)[:180], bg=bubble_bg, fg='#1E2E2B',
            font=('Segoe UI', 10), justify='left', anchor='w', wraplength=250,
        ).pack(side='left', fill='both')
        close = tk.Label(frame, text='✕', bg=bubble_bg, fg='#7A6A55', font=('Segoe UI', 8, 'bold'), cursor='hand2')
        close.pack(side='right', anchor='n', padx=(6, 0))
        close.bind('<Button-1>', lambda _e: self._close_say())
        for w in (frame, face):
            w.bind('<Double-Button-1>', lambda _e: (self._close_say(), self._handle_action('open_panel')))
        win.update_idletasks()
        w, h = win.winfo_reqwidth(), win.winfo_reqheight()
        wx, wy = self.root.winfo_x(), self.root.winfo_y()
        x = wx + DIAL_CX - DIAL_R - w - 6
        y = wy + DIAL_CY - h // 2
        if x < 8:  # sem espaço à esquerda: embaixo da Alba
            x = max(8, wx + DIAL_CX - w // 2)
            y = wy + DIAL_CY + DIAL_R + 26
        win.geometry(f'{w}x{h}+{int(x)}+{int(max(8, y))}')
        if os.name == 'nt':
            try:
                u = C.WinDLL('user32')
                hwnd_t = int(win.winfo_id())
                parent = u.GetParent(hwnd_t)
                if parent:
                    hwnd_t = int(parent)
                ex = u.GetWindowLongW(hwnd_t, -20)
                u.SetWindowLongW(hwnd_t, -20, ex | 0x00000080 | 0x08000000)  # TOOLWINDOW | NOACTIVATE
            except Exception:
                pass
        self._say_win = win
        self._say_hide_job = self.root.after(int(seconds * 1000), self._close_say)

    def _check_alba_messages(self):
        try:
            co = dict(self.store.coaching) if self.store.coaching else None
        except Exception:
            co = None
        if not co or not co.get('id') or co.get('id') == self._last_coaching_id:
            return
        self._last_coaching_id = co.get('id')
        if self.style != 'alba':
            return
        kind = co.get('kind')
        if kind == 'praise':
            self._cheer_until = time.monotonic() + 6.0
            mood = 'cheer'
        else:
            mood = 'worried'
        self._alba_say(co.get('message') or co.get('title') or '', mood=mood)

    def _tick(self):
        if self._closing or not self.root:
            return
        cmd = self._pop_command()
        if cmd:
            self._handle_action(cmd)
        self._redraw_clock()
        self._check_pilot_feedback()
        self._check_alba_messages()
        if os.name == 'nt' and self.hwnd and not self.hidden_by_user:
            # Garante que Win+D nao suma com o relogio e que nunca cubra outras janelas
            u = C.WinDLL('user32')
            if u.IsIconic(self.hwnd):
                u.ShowWindow(self.hwnd, 4)  # SW_SHOWNOACTIVATE
            self._pin_desktop()
        self.root.after(250, self._tick)

    def run(self):
        try:
            self._build_ui()
            self.tray = _Win32TrayIcon(self.icon_path, self.request_command)
            self.tray.start()
            self._tick()
            self._animate_face()
            self.root.mainloop()
        except Exception:
            try:
                import traceback
                self.data_root.mkdir(parents=True, exist_ok=True)
                (self.data_root / 'widget-error.log').write_text(traceback.format_exc(), encoding='utf-8')
            except Exception:
                pass
        finally:
            if self.tray:
                self.tray.stop()
