# Fluente Speak — LEIA-ME

> O app se chama **Fluente Speak** (antes: Fluente 2027). A pasta e os arquivos .bat mantêm o nome antigo. O site fica em https://muriloreiss.github.io/fluentespeak/ (o endereço antigo, /fluente-2027/, redireciona para o novo).

App gratuito para aprender inglês do zero à fluência (A1 → C2). Funciona **para sempre**, **sem login**, **sem assinatura**, **sem internet** (depois da primeira abertura) e **sem precisar do Claude**. Seu progresso fica guardado no próprio aparelho.

---

## 1. Abrir no computador

- Clique duas vezes no atalho **Fluente Speak** na Área de Trabalho.
  (Ou, dentro desta pasta, em **Abrir Fluente 2027.bat**.)
- O app abre no Chrome, numa janela própria. Se o Chrome não estiver instalado, abre no navegador padrão.
- O atalho liga um mini-servidor que já vem no Windows (nada é instalado). Ele desliga sozinho depois de 8 horas sem uso.
- No computador, o progresso também é salvo automaticamente no arquivo `dados\progresso.json` desta pasta. Se você limpar o navegador, o app recupera tudo sozinho desse arquivo.

> Se o atalho sumir: entre na pasta `tools`, clique com o botão direito em `criar-atalho.ps1` e escolha **Executar com o PowerShell**.

## 2. Primeiros passos

1. Na primeira abertura, escolha a meta diária, os seus interesses e se quer começar do zero ou fazer o **teste de nivelamento**.
2. Todo dia, toque em **Sessão do dia** na tela Início. Ela mistura **revisão** (mais da metade) com **frases novas** da jornada.
3. Complete as **3 missões do dia** para ganhar um escudo que protege a sua ofensiva (dias seguidos).
4. No fim de cada módulo há um **chefão**: 15 desafios, 3 vidas. Vencer libera o próximo módulo.

## 3. O que tem no app

| Onde | O que faz |
|---|---|
| **Jornada** | Níveis A1 → C2, módulos com lições de 5 a 10 minutos e uma avaliação no fim de cada módulo |
| **Sessão do dia** | Revisão inteligente (FSRS) + conteúdo novo, no tamanho da sua meta |
| **Conversas** | Situações reais por voz (restaurante, aeroporto, entrevista, gírias…), com caminhos diferentes |
| **Pronúncia** | Sons difíceis para brasileiros (TH, R, H, vogais, finais…), com nota palavra por palavra |
| **Shadowing** | Repetir junto, frase por frase, com velocidade ajustável e gravação para comparar |
| **Diário de fala** | 1 minuto por dia; mostra palavras por minuto e deixa você ouvir como falava no começo |
| **Escuta** | Ditado, compreensão com vozes diferentes, treino de velocidade e sotaques |
| **Leitura** | Textos por nível; toque em qualquer palavra para ver a tradução |
| **Escrita** | Propostas com corretor offline de erros típicos de brasileiros e resposta modelo |
| **Minijogos** | Relâmpago, montar frases, pares, completar, caça ao erro, ouvido afiado, soletrando |
| **Vocabulário por tema** | Música, séries, games, esportes, viagem, trabalho, tecnologia, comida |
| **Música e vídeos** | Cole o link de um vídeo do YouTube. Para músicas, o app busca a letra sozinho (base aberta LRCLIB) e já sincroniza cada linha com o vídeo; para séries, cole a legenda e sincronize à mão. Passos: contexto → sincronizar → ouvir lendo → com tradução → cantar junto (o botão **Ouvir o trecho no vídeo** toca exatamente a linha) |
| **Mãos livres** | Português → pausa → inglês → repetir, para treinar andando ou no ônibus |
| **Progresso** | Habilidades, quanto de uma conversa você já entende, cronograma até o C2, conquistas |
| **Configurações** | Perfil com **foto** (da galeria, câmera ou pasta do computador), tema claro/escuro, voz, microfone, **backup e restauração** |
| **Topo** | O **fogo** mostra a sequência de dias (calendário, recorde, proteções) e a **estrela** mostra o nível e o XP (como ganhar XP). |
| **Metas** | 3 metas por dia no Início; o **histórico de metas batidas** fica em Progresso → Metas batidas. |

Tema: o botão de sol/lua no topo alterna entre claro e escuro. Na primeira vez, o app segue o tema do aparelho.

## 4. Usar no celular (grátis)

O microfone do celular só funciona em sites com **HTTPS**. Por isso o app precisa ser publicado uma vez (grátis, no GitHub Pages):

1. Crie uma conta grátis em **https://github.com/signup** (se ainda não tiver).
2. Nesta pasta, clique duas vezes em **Publicar no celular.bat**.
3. Na janela que abrir, siga as instruções: copie o código de 8 letras, aperte Enter e cole no navegador para autorizar.
4. No fim aparece o endereço do seu app, algo como `https://SEU-USUARIO.github.io/fluentespeak/` (ele também é copiado automaticamente).
5. Abra esse endereço no celular:
   - **iPhone**: abra no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.
   - **Android**: abra no **Chrome** → menu **⋮** → **Instalar app** (ou **Adicionar à tela inicial**).
6. Pronto: o app abre como um aplicativo, funciona offline e guarda o progresso no celular.

Sempre que o app for atualizado nesta pasta, rode **Publicar no celular.bat** de novo para atualizar o site. Seu progresso **não** é publicado: só o app e o conteúdo vão para a internet.

> Alternativas sem GitHub: Netlify (arraste a pasta em https://app.netlify.com/drop) ou Cloudflare Pages. Qualquer hospedagem com HTTPS serve.

## 5. Conta, login e progresso entre aparelhos

O app pede **e-mail e senha** (crie a conta na primeira vez). O progresso fica salvo na conta e aparece em qualquer aparelho em que você entrar.

- **Esqueci minha senha**: na tela de login, toque em "Esqueci minha senha" e digite o e-mail. Chega um e-mail com um link para criar uma senha nova (olhe também o spam).
- **Vários aparelhos**: o progresso de cada aparelho é **juntado** na conta (nada se perde quando você estuda no PC e no celular).
- **Configurações → Conta**: "Salvar agora", "Trocar senha" (envia o mesmo e-mail) e "Sair da conta" (apaga o progresso só deste aparelho; ele continua na conta).
- Depois de entrar, o app funciona sem internet e sincroniza quando a internet voltar.
- As contas ficam no Firebase (Google, plano grátis), projeto **fluente-2027**, em https://console.firebase.google.com — lá você vê a lista de usuários em *Authentication*. As regras de segurança estão em `tools/firestore.rules` (cada pessoa só lê o próprio progresso).
- Para voltar a usar sem login, deixe vazios os campos de `js/config.js` e publique de novo.

O backup em arquivo (abaixo) continua funcionando como cópia extra.

## 5b. Backup e levar o progresso entre computador e celular

Em **Configurações → Backup e transferência**:

- **Baixar backup**: salva um arquivo `.json` com todo o seu progresso.
- **Compartilhar** (no celular): envia o backup por WhatsApp, e-mail, Drive…
- **Restaurar arquivo**: abre um backup e substitui o progresso atual (dá para desfazer).
- **Copiar como código / Colar código**: transfere o progresso como texto (útil para mandar por mensagem).

Para passar do PC para o celular: **Baixar backup** no PC → mande o arquivo para o celular → no app do celular, **Restaurar arquivo**. O app lembra você de fazer backup toda semana.

> Gravações do Diário de fala ficam só no aparelho onde foram feitas.

## 5c. Recursos novos (dezembro de 2026)

- **Conversa com IA** (Início ou Praticar): converse em inglês por voz ou texto com a IA (Gemini, gratuita pelo Firebase), em 10 situações (restaurante, entrevista, médico, viagem...). Ela corrige seus erros na hora, traduz se você quiser e mostra um resumo para revisar no fim.
- **Ler e ouvir (textos sob medida)**: a IA cria textos e áudios originais do A1 ao C2, sobre o assunto que você escolher, com vocabulário e perguntas.
- **Corrigir texto**: cole um texto em inglês e receba a versão corrigida com explicações em português.
- **Ranking de amigos** (Progresso → Ranking): ranking semanal de XP com amigos adicionados por código.
- **Metas da semana** (Progresso → Metas): 3 metas por semana com recompensa de XP, além das metas do dia.
- **Praticar por área**: seis áreas, cada uma só com os treinos da sua habilidade (Conversação, Pronúncia, Escuta, Leitura, Escrita e Vocabulário). O Início mostra só o estudo do dia.
- **Conversa com IA**: escolha a situação ou um assunto seu, fale ou escreva; a IA corrige com "Mais natural", mostra tradução e sugestão de resposta, e a conversa continua se você sair da tela.
- **Prova de nível** (Progresso → Prova de nível): prova adaptativa de 10 minutos (gramática, vocabulário, leitura e escuta) com resultado de A1 a C2 e gráfico de evolução. Recomendada a cada 30 dias.
- **Lembrete diário** (Configurações → Lembrete diário): cria um alarme diário no calendário do celular ou do PC; no Android e no computador também dá para ligar os avisos do app.
- **Mais conteúdo B2–C2**: 16 pacotes novos de frases (B2 e C1, em todos os temas), leituras e escutas C1/C2.

> A IA precisa ser ativada uma vez no Firebase: console.firebase.google.com → projeto → **AI Logic** → Gemini Developer API → **Ativar API**.

## 6. Voz e microfone

- **Voz**: o app usa vozes naturais gravadas (quando disponíveis) e, como reserva, a voz do próprio aparelho. Em **Configurações → Som e voz** você escolhe a velocidade e o sotaque (americano, britânico e outros, conforme o aparelho).
- **Reconhecimento de fala**, em três camadas:
  1. **Do navegador** (Chrome, Edge, Safari): rápido, precisa de internet.
  2. **No aparelho (offline)**: o app tem um reconhecedor próprio (Whisper). Ele entra sozinho quando o do navegador falha, não existe ou transcreve a fala em português em vez de inglês (o app percebe isso e troca na hora). Na primeira vez, baixa uns 75 MB (modelo Whisper base, mais preciso com sotaque brasileiro); depois funciona sem internet. Para deixar pronto antes: **Configurações → Microfone → Baixar**.
  3. **Gravar e se autoavaliar**: se nada disso estiver disponível, você grava, ouve a si mesmo e o modelo, e diz como foi.
- **Microfone bloqueado?** Toque no cadeado ao lado do endereço (computador) ou em **Ajustes do aparelho → Safari/Chrome → Microfone** e permita. Sem microfone, os exercícios de fala viram exercícios de escuta: nada trava.

### Parceiro IA (opcional, só no computador)

Em **Praticar → Parceiro IA** você conversa à vontade em inglês (escrevendo ou falando) e recebe dicas de correção, ou cola um texto para a IA corrigir. Tudo roda no seu próprio computador, de graça e sem internet, usando o **Ollama**.

- Para ativar: na pasta `tools`, clique com o botão direito em **instalar-ollama.ps1** → **Executar com o PowerShell**. Ele instala o Ollama e baixa o modelo `gemma3:4b` (uns 3 GB).
- Precisa de um PC com pelo menos 8 GB de memória (ideal: placa de vídeo com 6 GB).
- Se o Ollama estiver desligado, a tela explica como ligar. O resto do app funciona igualzinho sem ele.
- Respostas de IA podem conter erros: em caso de dúvida, confie no conteúdo do curso.

## 7. Problemas comuns

| Problema | Solução |
|---|---|
| O atalho não abre nada | Abra `Abrir Fluente 2027.bat`. Se aparecer aviso de porta ocupada, reinicie o computador. |
| Apareceu “Nova versão disponível” | Toque em **Atualizar**. Seu progresso continua. |
| Meu progresso sumiu no PC | Feche e abra pelo atalho: o app recupera de `dados\progresso.json`. Ou restaure o último backup em Configurações. |
| No iPhone o progresso sumiu | Use o app **instalado na tela inicial** (o Safari apaga dados de sites que não foram abertos por 7 dias). Restaure o backup em Configurações. |
| A voz está robótica | Instale vozes melhores no aparelho (Windows: Configurações → Hora e idioma → Fala; iPhone: Ajustes → Acessibilidade → Conteúdo Falado → Vozes) ou use o Chrome. |
| O vídeo do YouTube não toca | Alguns vídeos não permitem ser tocados fora do YouTube. Abra o vídeo no YouTube e acompanhe a letra pelo app. |

## 8. Para quem quiser mexer no conteúdo

Todo o conteúdo está em arquivos de texto simples, fáceis de editar:

- `content/course/*.txt` — a jornada (um arquivo por módulo): `inglês | português | foco | alternativas`
- `content/extra/*.txt` — conversas, leituras, escuta, escrita, pronúncia, pacotes, caça ao erro, diário, nivelamento
- `content/dict*.txt` — dicionário da tradução ao toque

Depois de editar, gere os dados com o Node.js instalado: `node tools/build.mjs` (ele também confere erros e avisa palavras sem tradução). Os testes ficam em `tests/` (`node --test tests/unit`).

## 9. Créditos

- Reconhecimento de fala offline: modelo **Whisper tiny.en** (OpenAI, licença MIT) rodando com **Transformers.js** (Hugging Face, Apache 2.0) e **ONNX Runtime Web** (Microsoft, MIT).
- Todo o resto (código, lições, conversas, textos e exercícios) foi feito especialmente para o Fluente Speak.
