# Compasso no macOS (MacBook Apple Silicon e Intel)

O **Compasso** roda nativamente no macOS usando apenas a biblioteca padrão do **Python 3.9+** — **sem precisar instalar pacotes `pip`**. Todo o frontend Alba (tela de login, painel, bússola 3D, MediaPipe/câmera local, 3 cenas de luz e Estúdio Web) e a extensão de navegador funcionam de forma idêntica ao Windows.

---

## 1. Como executar no MacBook (em 30 segundos)

### Opção A — Pelo Terminal (recomendado na 1ª vez)
```bash
git clone -b compasso-aprovacao https://github.com/grupo-zeta/prob-tech-fit-cp01.git
cd prob-tech-fit-cp01
chmod +x Iniciar-Compasso.command Parar-Compasso.command
python3 app.py --open
```

### Opção B — Clique duplo pelo Finder
Depois de rodar `chmod +x Iniciar-Compasso.command` uma vez (ou se já estiver com permissão de execução):
- Dê **duplo clique em `Iniciar-Compasso.command`** no Finder.
- O servidor sobe em `http://127.0.0.1:8765/` e abre automaticamente no **Chrome**, **Brave**, **Edge** ou **Safari** (se tiver Chrome/Brave/Edge instalado, abre em janela limpa `--app=`).
- Para encerrar o servidor, pressione `Ctrl + C` no terminal ou dê duplo clique em `Parar-Compasso.command`.

> **Se o macOS bloquear o clique duplo na primeira vez:** clique com o botão direito em `Iniciar-Compasso.command` → **Abrir** → **Abrir**.

---

## 2. O que funciona nativamente no macOS

| Recurso | Como funciona no macOS | Permissão necessária |
| :--- | :--- | :--- |
| **Interface Alba + Bússola 3D + Login** | Servido localmente em `http://127.0.0.1:8765/` | Nenhuma |
| **Câmera local (MediaPipe, olhar, postura, FACS)** | Processamento 100% local no navegador | Permitir câmera no navegador |
| **App ativo + Tempo ocioso + Movimento do mouse** | `NSWorkspace` + `CoreGraphics` nativos | Nenhuma |
| **Título exato da janela ativa** | `System Events` / `CGWindowList` | *Acessibilidade* (opcional, melhora precisão) |
| **Contagem de cadência (teclado/cliques/scroll)** | `CGEventTap` passivo (*listen-only*, nunca lê o que foi digitado) | *Monitoramento de Entrada* (opcional) |
| **Capturas locais de janela (opt-in)** | `/usr/sbin/screencapture` + `/usr/bin/sips` | *Gravação de Tela* (somente se ativar capturas) |
| **Iniciar junto com o macOS** | `~/Library/LaunchAgents/com.grupozeta.compasso.plist` | Nenhuma (ativável no rodapé do app) |
| **Extensão de bloqueio de sites** | Pasta `extension/` no Chrome, Brave ou Edge | Carregar sem compactação em `chrome://extensions` |
| **Banco de dados local (SQLite)** | `~/Library/Application Support/Compasso/compasso.sqlite3` | Nenhuma |

---

## 3. Permissões opcionais do macOS (para sensores completos)

O Compasso **já funciona sem liberar nenhuma permissão extra** (câmera, app ativo, tempo ocioso, mouse, diagnóstico e extensão). Para ativar também **título detalhado de janelas**, **cadência de teclado/cliques** ou **capturas opt-in**:

1. Abra **Ajustes do Sistema → Privacidade e Segurança**:
   - **Acessibilidade**: adicione o **Terminal** (ou iTerm / VS Code / Python que você usa para iniciar o Compasso).
   - **Monitoramento de Entrada** (*Input Monitoring*): adicione o **Terminal** (para contagem numérica de teclas/cliques — o Compasso **nunca** registra texto digitado).
   - **Gravação de Tela** (*Screen Recording*): somente se quiser usar capturas de janela opcionais.
2. Reinicie o `python3 app.py --open` após conceder a permissão.

> **Dica de navegador para câmera + extensão:** recomendamos abrir no **Google Chrome**, **Brave** ou **Microsoft Edge** no MacBook (todos suportam `extension/` e WebGL/MediaPipe com aceleração de hardware).

---

## 4. (Opcional) Gerar um `Compasso.app` nativo para o Mac

Se quiser um aplicativo `.app` autônomo em `/Applications` no MacBook:

```bash
python3 -m pip install pyinstaller
python3 build_macos.py
```

O pacote pronto será criado em `dist/Compasso.app`.
