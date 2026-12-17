# Compasso

Aplicativo aberto para **Windows e macOS (MacBook Apple Silicon e Intel)** que acompanha sessões de estudo e trabalho, registra sinais locais e ajuda o próprio usuário a revisar seu ritmo. Interface Alba em português, com tela de login editorial, bússola 3D interativa, foco, relatório e análise de contexto. O código do aplicativo usa licença MIT; as dependências mantêm suas licenças.

**Não exige ChatGPT, Codex ou assinatura de IA.** O modo padrão funciona localmente, sem modelo generativo, chave de API ou conta externa. A interpretação das capturas é opcional: Ollama no próprio PC/Mac ou OpenAI com chave e créditos próprios.

## Abrir

### macOS (MacBook M1/M2/M3/M4 e Intel)

Consulte o guia dedicado em [MACOS.md](MACOS.md). Resumo rápido:
- **Pelo Terminal:** `python3 app.py --open` (usa apenas a biblioteca padrão do Python 3.9+, sem pacotes `pip`).
- **Clique duplo no Finder:** execute `chmod +x Iniciar-Compasso.command Parar-Compasso.command` uma vez e abra **Iniciar-Compasso.command**.
- Os dados ficam em `~/Library/Application Support/Compasso`.

### Windows (versão portátil ou código-fonte)

- **Portátil:** execute **Compasso.exe** mantendo a pasta `_internal` junto do executável (Python já incluído; dados em `%LOCALAPPDATA%\Compasso`).
- **Código-fonte:** instale Python 3.9+ e execute **Iniciar-Compasso.cmd** ou `python app.py --open` (não há pacotes pip obrigatórios).

O HUD abre em modo aplicativo no Chrome/Edge/Brave (ou no navegador padrão). O servidor atende somente na própria máquina (`127.0.0.1:8765`). Para iniciar apenas o servidor: `python3 app.py --no-open --no-tray`.

## Tela simples e a Alba

O painel abre numa tela simples, com um ponto de foco só: a **Alba**, uma bússola com carinha, o cronômetro com um botão e o dia em 3 números (no foco, distraído e maior sequência). A ponteira da Alba aponta para o norte quando você está no foco e entorta quando você se distrai.

A Alba é a voz única do Compasso. Os avisos do acompanhamento em segundo plano, do Mentor e do piloto automático aparecem no balão dela e nas notificações do sistema como frases curtas e informais. A explicação em linguagem simples e o estudo de referência ficam em **Saiba mais**. Nos alertas, **Fez sentido? 👍 👎** continua alimentando a avaliação da fase de testes.

**Painel completo** (no topo) mostra todas as abas, renomeadas para Agora, Relatório e Dicas; **Modo simples** volta para a tela da Alba. No Relatório, o dia aparece resumido, com os programas onde você mais focou e os que mais tiraram seu foco; **Baixar resumo (PDF)** gera uma página só. Curva de foco, autorreflexão, evolução, aplicativos, janelas e o **PDF completo** ficam em **Ver todos os dados**.

### Alba na área de trabalho

No Windows, o widget da área de trabalho agora é a Alba, no lugar do relógio. A ponteira segue o seu momento: norte no foco, entortada na distração, olhos fechados na pausa ou quando você sai do computador. Embaixo dela fica o tempo da sessão. Os recados do acompanhamento (elogio, desvio, celular) aparecem num balão ao lado dela e somem sozinhos. Clique duas vezes na Alba para abrir o painel; passe o mouse para ver os controles. O relógio clássico continua disponível em **Trocar Alba / Relógio**, no botão direito.

### Painel completo enxuto

O painel completo mostra só o essencial: na aba Agora, a sessão, a câmera e as preferências; na aba Dicas, os 4 indicadores e o que está indo bem ou mal. Ferramentas e medidas técnicas (cenário de estudo, atalhos de exercício, copiloto, sinais ao vivo, gatilhos e o cartão da fase de testes) ficam no **Modo avançado**, no rodapé. Exercícios guiados, voz e respiração estão no menu **⋯**.

## Permissões na primeira execução

Na primeira vez que abre (e uma vez depois de atualizar para esta versão), o Compasso mostra a tela **Antes de começar**, com três opções independentes:

- **Iniciar junto com o computador** (vem marcada): registra o iniciador na conta atual do Windows ou do macOS.
- **Acompanhar o uso continuamente** (vem marcada): abre a sessão automática que aprende com o uso do dia a dia — aplicativos, títulos de janela, tempo e contagens de teclado e mouse.
- **Usar a câmera em segundo plano** (vem desmarcada): mantém a webcam ativa, mesmo com o painel fechado, para medir olhar, cabeça e postura. Nenhum vídeo ou foto é gravado.

Nada disso roda antes da resposta. As escolhas podem ser revistas a qualquer momento em **Revisar permissões**, no rodapé do painel. Pela bandeja do Windows dá para **Pausar câmera por 1 hora** (ela volta sozinha) ou desligá-la, e o texto do ícone mostra se a câmera está ligada.

## Começar uma sessão

1. Selecione um dos perfis prontos ou crie seu projeto em **+ Proj.**
2. Escolha um bloco, **Personalizar** para informar de 1 a 1440 minutos, ou **Contínuo / 24h** para acompanhar sem limite de sessão.
3. A opção **Câmera automática** segue o que foi escolhido na tela de permissões. Ao clicar em **Iniciar foco**, o navegador solicita a permissão necessária; se a câmera for recusada ou estiver ausente, o acompanhamento de janelas e entradas continua.
4. Quando o rosto e as íris forem encontrados, siga a calibração de cinco alvos: centro, esquerda, direita, acima e abaixo. Clique em **Começar calibração** uma vez. A tela é ampliada quando o navegador permite; acompanhe somente o alvo amarelo. Os pontos avançam automaticamente depois de um intervalo de fixação e uma coleta espaçada. Se um ponto falhar, o aplicativo explica o motivo e permite repetir somente ele.
5. A seta **amarela**, na região dos olhos, mostra a direção ocular estimada. A seta **vermelha**, no nariz, mostra a direção da cabeça. Sem calibração válida, o programa não inventa uma direção ocular.
6. Pause ou conclua. O tempo, as categorias e os registros ficam salvos no PC. O relatório permite consultar cada dia, exportar PDF/CSV e gerar backup JSON.

Os perfis incluem programação, revisão por recuperação ativa, leitura com autoexplicação, exercícios, escrita e acompanhamento contínuo. Cada perfil mostra seu método e uma referência. **Os minutos são sugestões de organização, não um prazo cientificamente garantido para aprender algo.** Consulte `REFERENCIAS.md`.

## Inicialização do Windows e acompanhamento contínuo

Marque **Iniciar junto com o Windows** (na tela de permissões ou no rodapé) para registrar somente o iniciador do Compasso na conta atual do Windows. No próximo login, o serviço abre e apresenta a seleção de perfil, duração e câmera. A opção **Mostrar seleção de foco ao iniciar o Windows** permite desativar ou reativar esse pop-up. **Escolher depois** deixa o programa disponível pela bandeja, sem iniciar uma sessão.

O modo contínuo mantém o acompanhamento durante o uso do PC, inclusive atravessando a meia-noite. Cada relatório considera as amostras daquele dia. Pausas e períodos de suspensão do computador não entram no tempo ativo. Isso não é uma recomendação para estudar ou trabalhar por 24 horas. Com **Usar a câmera em segundo plano** autorizada, a visão local roda em um processo de navegador sem janela e continua com o painel fechado; a luz da webcam fica acesa. Sem essa autorização, a câmera só é usada pelo painel aberto, depois de **Iniciar foco**. O monitor nativo pode continuar na sessão enquanto o serviço estiver em execução.

Na bandeja, dê duplo clique para reabrir e use **Encerrar Compasso** para parar o serviço. Para impedir a abertura no próximo login, desmarque a inicialização no aplicativo ou nas configurações de inicialização do Windows.

## Proteger sites durante o foco

A pasta `extension/` contém a extensão para Brave, Edge e Chrome. No aplicativo, abra **Preparar o bloco → Como instalar**. No gerenciador de extensões do navegador, ative o modo de desenvolvedor, escolha **Carregar sem compactação / Load unpacked** e selecione essa pasta. O navegador apresenta as permissões; a extensão precisa de acesso aos sites para aplicar as regras. Instale-a no navegador e perfil que você realmente utiliza.

Escolha uma lista de sites bloqueados ou uma lista de sites permitidos. O início protegido exige uma extensão conectada. As regras valem somente para uma sessão ativa, são retiradas ao pausar/concluir e são removidas quando a extensão detecta que o aplicativo desconectou. A sincronização normalmente leva cerca de 5 segundos; se o navegador suspender o serviço da extensão, pode levar até 30 segundos.

Uma página já aberta recebe uma proteção visual, preservando seu conteúdo e rascunhos. Mídia HTML em reprodução nessa página é pausada; não é retomada automaticamente. Novas navegações restritas são redirecionadas à página do Compasso. O recurso não é um controle parental ou barreira contra adulteração: não bloqueia aplicativos nativos, outros perfis, navegadores sem a extensão, todo tráfego em segundo plano ou áudio produzido por outros mecanismos. Não tenta fechar programas ou descartar documentos.

## Capturas e privacidade

O servidor atende somente em `127.0.0.1`, confere o endereço de quem chama e exige um token local em todas as leituras e ações de `/api/` (exceto o aviso da extensão e o "acordar" da segunda instância). O token fica no arquivo `compasso.sqlite3.token`, ao lado do banco, na pasta de dados do usuário, e nunca vai para o backup. O painel aberto pelo atalho ou pela bandeja já recebe o token; aberto de outro jeito, ele avisa para usar o atalho. Isso impede que outra conta do mesmo computador leia sessões, capturas, câmera ou backup.

Capturas de tela vêm desligadas e precisam ser autorizadas **para cada sessão**. A região visível da janela em primeiro plano é capturada no intervalo escolhido. **Capturar em 5s** dá tempo para trocar de janela. Capturas param com a pausa e podem ser desligadas pelo botão **Parar capturas e envios**. Um envio já iniciado pode terminar.

Há limite de 48 capturas por sessão e até 8 análises automáticas. As imagens brutas ficam localmente por aproximadamente 24 horas, podem ser apagadas pelo usuário e são apagadas após uma análise bem-sucedida. Os resumos permanecem no histórico. As janelas de acesso e gerenciadores de senha reconhecidos são ignorados, mas essa verificação não garante detectar todo conteúdo sensível: notificações ou outras janelas sobrepostas podem aparecer na região capturada. Revise as imagens antes de um envio externo.

Os sensores guardam horários, aplicativos, títulos/IDs de janelas, contagens de teclado/mouse, movimento amostrado do ponteiro e estimativas numéricas da câmera. Não guardam texto digitado, áudio, vídeo ou identificação facial. O navegador não envia o conteúdo das páginas para a IA por meio da extensão. A captura de tela é uma função separada e explícita.

## Três modos de análise

- **Local — métricas sem modelo:** padrão. Calcula categorias, trocas, cobertura visual e sugestões por regras. Não interpreta o conteúdo de uma imagem e não se apresenta como modelo de IA treinado.
- **Ollama — modelo visual local:** opcional, sem conta OpenAI. Instale Ollama e um modelo que aceite imagens, como `gemma3:4b`; selecione esse modo e o nome do modelo. O aplicativo chama somente o serviço local no próprio PC. Não há migração automática para nuvem se ele falhar. O modelo não vem incluído: exige download separado e recursos de memória/processamento adequados.
- **OpenAI — API opcional:** cada pessoa configura a própria chave e créditos. A chave pode estar na variável de ambiente `OPENAI_API_KEY` ou no arquivo local `.env.local`, junto do aplicativo. Nunca publique esse arquivo. A chamada usa o modelo `gpt-6-luna`, saída estruturada e `store: false`. Isso não equivale a prometer retenção zero pelo provedor; valem as políticas da API. O uso pode ter custo independente do plano ChatGPT/Codex.

Para uma análise manual, selecione de uma a quatro capturas da mesma sessão no relatório, escolha o provedor e confirme o processamento. As respostas são sugestões baseadas em amostras, sujeitas a erros. Não diagnosticam atenção, emoções, fadiga ou condições de saúde e não devem decidir notas, acesso à educação ou avaliação de outras pessoas. O alinhamento das imagens é comparado ao objetivo declarado, sem bloquear sites por decisão autônoma da IA.

## Precisão dos sinais

MediaPipe fornece malha refinada com íris e pontos corporais. O Compasso estima gaze por posição relativa das íris e calibração individual; não mede exatamente o ponto visto na tela. Direção da cabeça usa geometria facial em três eixos. Os ângulos são aproximados. Postura inclui ombros, tronco, quadris e ângulos de cotovelos/joelhos visíveis; partes ocultas ficam sem leitura. Não é uma avaliação ergonômica ou clínica. Óculos, luz, enquadramento e características individuais afetam os resultados.

A inatividade significa ausência de entrada por pelo menos 60 segundos, não desatenção. O nome do aplicativo não explica sozinho o propósito do seu uso: classifique cada contexto de janela de acordo com a tarefa.

## Backup

No relatório, **Exportar backup** cria JSON com sessões, amostras, categorias e resumos. Não inclui chave nem imagens brutas. Para restaurar em um banco novo, use `python Restaurar-Backup.py backup.json novo-banco.sqlite3`. O restaurador recusa sobrescrever dados e aceita formatos anteriores. Imagens ausentes ficam expiradas, preservando os resumos.

No código-fonte, os dados ficam em `data/`; no portátil, em `%LOCALAPPDATA%\Compasso`. Encerre o serviço antes de copiar bancos diretamente. Migrações criam uma cópia SQLite consistente antes de adicionar colunas.

## Compartilhar no GitHub

Publique a **cópia pública limpa** ou o pacote de código-fonte gerado por `empacotar.py`. A pasta de trabalho do autor pode conter `.env.local`, bancos e capturas; ela não deve ser enviada diretamente por arrastar e soltar. `.gitignore` protege esses caminhos em Git, e o empacotador exclui credenciais, dados, imagens de uso, caches e builds.

A distribuição não carrega a chave do autor. Para os colegas, o modo local não exige cadastro ou pagamento. Publique o ZIP portátil como release e os fontes no repositório. Não há instalação de IA local ou criação de conta externa automática.

## Desenvolvimento

`python -m unittest discover -s tests -v` verifica armazenamento, consentimento, janelas, movimento, modelos opcionais e sessões contínuas. Os scripts Node em `tests/` verificam visão, bloqueio real em perfil isolado e interface. Use `COMPASSO_PORT` e `COMPASSO_DB` para bancos e portas de teste separados. Nenhum teste automatizado depende de webcam física.

Para gerar o Windows portátil, instale PyInstaller em um ambiente de build e execute `python build_windows.py`. A saída fica em `dist/Compasso`. `python empacotar.py Compasso-fontes.zip` gera a distribuição de fontes limpa. Veja `VALIDACAO.md` para o que foi efetivamente verificado e o que permanece dependente de teste humano.

[Guia de IA local](OLLAMA.md): configuração do Ollama e evidência do teste real com imagem sintética.

## Cancelar e consultar listas

**Concluir** mantém a sessão no histórico. **Cancelar sessão** pede confirmação e descarta o tempo, as amostras, capturas e resumos locais somente da sessão atual; projetos e sessões anteriores são preservados. A câmera para e a proteção de sites é desligada. Um envio externo já iniciado não pode ser desfeito, mas o resultado não é reinserido na sessão cancelada.

No relatório, aplicativos e janelas mostram os três itens com mais tempo. **Ver todos** expande cada lista separadamente e **Mostrar só três** recolhe. Exportações continuam completas. O ícone na bandeja e o título da janela usam somente Compasso.
