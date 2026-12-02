"""Daemon multiplataforma de visão computacional local em segundo plano.

Mantém a webcam ativa continuamente (100% local via MediaPipe Holistic em modo
Eco-FPS adaptativo) mesmo quando o Painel web do Compasso é fechado — rodando
em um processo Chromium/Edge headless isolado, sem janela visível nem ícone na
barra de tarefas, e protegido por Win32 Job Object para encerramento limpo sem
processos órfãos.
"""
import ctypes as C
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

from platform_runtime import _chromium_candidates

if os.name == 'nt':
    from ctypes import wintypes as W
else:
    W = None


class _IO_COUNTERS(C.Structure):
    _fields_ = [
        ('ReadOperationCount', C.c_uint64),
        ('WriteOperationCount', C.c_uint64),
        ('OtherOperationCount', C.c_uint64),
        ('ReadTransferCount', C.c_uint64),
        ('WriteTransferCount', C.c_uint64),
        ('OtherTransferCount', C.c_uint64),
    ]


class _JOBOBJECT_BASIC_LIMIT_INFORMATION(C.Structure):
    _fields_ = [
        ('PerProcessUserTimeLimit', C.c_int64),
        ('PerJobUserTimeLimit', C.c_int64),
        ('LimitFlags', C.c_uint32),
        ('MinimumWorkingSetSize', C.c_size_t),
        ('MaximumWorkingSetSize', C.c_size_t),
        ('ActiveProcessLimit', C.c_uint32),
        ('Affinity', C.c_size_t),
        ('PriorityClass', C.c_uint32),
        ('SchedulingClass', C.c_uint32),
    ]


class _JOBOBJECT_EXTENDED_LIMIT_INFORMATION(C.Structure):
    _fields_ = [
        ('BasicLimitInformation', _JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ('IoInfo', _IO_COUNTERS),
        ('ProcessMemoryLimit', C.c_size_t),
        ('JobMemoryLimit', C.c_size_t),
        ('PeakProcessMemoryUsed', C.c_size_t),
        ('PeakJobMemoryUsed', C.c_size_t),
    ]


def find_vision_browser():
    for candidate in _chromium_candidates():
        try:
            if candidate and Path(candidate).is_file():
                return Path(candidate)
        except OSError:
            continue
    return None


def build_vision_worker_command(browser_path, url, profile_dir):
    return [
        str(browser_path),
        '--headless=new',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--disable-features=CalculateNativeWinOcclusion',
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-sync',
        '--disable-extensions',
        '--disable-logging',
        '--log-level=3',
        f'--user-data-dir={profile_dir}',
        str(url),
    ]


class VisionDaemon:
    """Gerencia o processo silencioso de visão local com reinício automático e limpeza garantida."""

    def __init__(self, port, token, data_root, browser_path=None):
        self.port = int(port)
        self.token = str(token or '')
        self.data_root = Path(data_root)
        self.profile_dir = self.data_root / 'vision_browser'
        self.browser_path = Path(browser_path) if browser_path else find_vision_browser()
        self.available = bool(self.browser_path and self.browser_path.is_file())
        self._lock = threading.Lock()
        self._proc = None
        self._job_handle = None
        self._enabled = False
        self._shutdown = False
        self._restarts = 0
        self._watchdog = None

    @property
    def url(self):
        return f'http://127.0.0.1:{self.port}/vision-worker.html?token={self.token}'

    def is_running(self):
        with self._lock:
            return self._proc is not None and self._proc.poll() is None

    def start(self):
        if not self.available:
            return False
        with self._lock:
            self._shutdown = False
            self._enabled = True
            self._restarts = 0
            started = self._spawn_locked()
            if self._watchdog is None or not self._watchdog.is_alive():
                self._watchdog = threading.Thread(
                    target=self._watch_loop, daemon=True, name='CompassoVisionWatchdog',
                )
                self._watchdog.start()
            return started

    def stop(self, permanent=False):
        with self._lock:
            self._enabled = False
            if permanent:
                self._shutdown = True
            self._kill_locked()

    def set_enabled(self, enabled):
        if enabled:
            return self.start()
        self.stop(permanent=False)
        return True

    def _attach_win_job(self, proc):
        if os.name != 'nt' or W is None:
            return None
        try:
            k = C.WinDLL('kernel32', use_last_error=True)
            k.CreateJobObjectW.argtypes = [C.c_void_p, W.LPCWSTR]
            k.CreateJobObjectW.restype = W.HANDLE
            k.SetInformationJobObject.argtypes = [W.HANDLE, C.c_int, C.c_void_p, W.DWORD]
            k.SetInformationJobObject.restype = W.BOOL
            k.AssignProcessToJobObject.argtypes = [W.HANDLE, W.HANDLE]
            k.AssignProcessToJobObject.restype = W.BOOL
            job = k.CreateJobObjectW(None, None)
            if not job:
                return None
            info = _JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
            # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE (0x2000)
            info.BasicLimitInformation.LimitFlags = 0x2000
            JobObjectExtendedLimitInformation = 9
            k.SetInformationJobObject(job, JobObjectExtendedLimitInformation, C.byref(info), C.sizeof(info))
            ok = k.AssignProcessToJobObject(job, W.HANDLE(int(proc._handle)))
            if not ok:
                k.CloseHandle(job)
                return None
            return job
        except Exception:
            return None

    def _spawn_locked(self):
        if not self.available:
            return False
        if self._proc is not None and self._proc.poll() is None:
            return True
        self._kill_locked()
        try:
            self.profile_dir.mkdir(parents=True, exist_ok=True)
            cmd = build_vision_worker_command(self.browser_path, self.url, self.profile_dir)
            kwargs = {
                'stdin': subprocess.DEVNULL,
                'stdout': subprocess.DEVNULL,
                'stderr': subprocess.DEVNULL,
            }
            if os.name == 'nt':
                kwargs['creationflags'] = getattr(subprocess, 'CREATE_NO_WINDOW', 0x08000000)
            else:
                kwargs['start_new_session'] = True
            self._proc = subprocess.Popen(cmd, **kwargs)
            self._job_handle = self._attach_win_job(self._proc)
            return True
        except OSError:
            self._proc = None
            self._job_handle = None
            return False

    def _kill_locked(self):
        proc = self._proc
        job = self._job_handle
        self._proc = None
        self._job_handle = None
        if os.name == 'nt' and job:
            try:
                k = C.WinDLL('kernel32', use_last_error=True)
                k.TerminateJobObject.argtypes = [W.HANDLE, W.UINT]
                k.TerminateJobObject.restype = W.BOOL
                k.CloseHandle.argtypes = [W.HANDLE]
                k.CloseHandle.restype = W.BOOL
                k.TerminateJobObject(job, 0)
                k.CloseHandle(job)
            except Exception:
                pass
        if proc is not None:
            try:
                if proc.poll() is None:
                    if os.name == 'nt':
                        subprocess.run(
                            ['taskkill', '/PID', str(proc.pid), '/T', '/F'],
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0x08000000),
                            timeout=3,
                            check=False,
                        )
                    else:
                        import signal
                        try:
                            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
                        except OSError:
                            proc.terminate()
                    try:
                        proc.wait(timeout=2)
                    except subprocess.TimeoutExpired:
                        proc.kill()
            except Exception:
                pass

    def _watch_loop(self):
        while True:
            time.sleep(3.0)
            with self._lock:
                if self._shutdown:
                    return
                if not self._enabled:
                    continue
                alive = self._proc is not None and self._proc.poll() is None
                if alive:
                    self._restarts = 0
                    continue
                self._restarts += 1
                backoff = min(30.0, 2.5 * self._restarts)
            time.sleep(backoff)
            with self._lock:
                if self._shutdown or not self._enabled:
                    return
                if self._proc is None or self._proc.poll() is not None:
                    self._spawn_locked()
