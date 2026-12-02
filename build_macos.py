"""Build a standalone macOS Compasso.app bundle using PyInstaller (run on macOS).

Usage on a MacBook:
    python3 -m pip install pyinstaller
    python3 build_macos.py
Output:
    dist/Compasso.app
"""
from pathlib import Path
import plistlib
import subprocess
import sys


def main():
    if sys.platform != 'darwin':
        raise SystemExit('Execute build_macos.py em um Mac (macOS) para gerar dist/Compasso.app.')

    root = Path(__file__).resolve().parent
    web_dir = root / 'web' if (root / 'web' / 'index.html').is_file() else root / '_internal' / 'web'
    ext_dir = root / 'extension'
    if not web_dir.is_dir():
        raise SystemExit(f'Pasta web não encontrada em {web_dir}')

    cmd = [
        sys.executable, '-m', 'PyInstaller',
        '--noconfirm',
        '--clean',
        '--windowed',
        '--name', 'Compasso',
        '--osx-bundle-identifier', 'com.grupozeta.compasso',
        '--add-data', f'{web_dir}:web',
        '--add-data', f'{ext_dir}:extension',
        str(root / 'app.py'),
    ]
    subprocess.run(cmd, cwd=root, check=True)

    plist_path = root / 'dist' / 'Compasso.app' / 'Contents' / 'Info.plist'
    if plist_path.is_file():
        with plist_path.open('rb') as fh:
            info = plistlib.load(fh)
        info['NSCameraUsageDescription'] = 'O Compasso usa a câmera localmente (sem gravar vídeo) para estimar olhar, postura e sinais de cansaço.'
        info['NSAppleEventsUsageDescription'] = 'O Compasso consulta o aplicativo ativo no macOS para registrar seu tempo de foco localmente.'
        info['NSScreenCaptureUsageDescription'] = 'Permissão opcional usada apenas quando você autoriza capturas locais de janela durante uma sessão.'
        with plist_path.open('wb') as fh:
            plistlib.dump(info, fh)
    print('Bundle gerado em:', root / 'dist' / 'Compasso.app')


if __name__ == '__main__':
    main()
