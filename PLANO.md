# Fluente 2027 — Plano do projeto

App web gratuito para brasileiros aprenderem inglês do zero ao C2. Funciona para sempre, sem login, sem servidor pago, sem IA paga. Universal: cada pessoa configura meta, interesses e nível na primeira abertura.

## Princípios
- Tudo que aparece na tela funciona. Nada de "em breve", tela vazia ou conteúdo falso.
- Lições curtas (5–10 min), ritmo rápido, cara de jogo. Mais da metade de cada sessão é revisão (FSRS).
- Gramática = blocos de montar frases. Vocabulário sempre dentro de frases reais.
- Falar desde o 1º dia. Foco nos sons difíceis para brasileiros.
- Se algo falhar (microfone, internet, voz), existe alternativa e o progresso nunca se perde.

## Arquitetura
- **HTML + CSS + JavaScript puro (ES modules)**, sem framework e sem etapa de build obrigatória para rodar. Nada que quebre com o tempo.
- **PWA**: `manifest.webmanifest` + `sw.js` (cache offline, instalável no iPhone/Android/PC).
- **Conteúdo** escrito em `content/*.txt` (formato de linhas simples) → compilado por `tools/build.mjs` para `data/*.json`, com validação automática.
- **Progresso**: `localStorage` (estado principal + cópia de segurança automática), `IndexedDB` (gravações do diário). No PC, o servidor local também salva `dados/progresso.json` (sobrevive a limpeza do navegador). Backup/restauração por arquivo ou código de texto.
- **PC**: atalho → `tools/servidor.ps1` (mini-servidor do próprio Windows, sem instalar nada) → abre o Chrome em `http://localhost:5827`.
- **Celular**: publicação grátis em HTTPS (GitHub Pages) → "Adicionar à tela inicial".
- **Voz**: arquivos de áudio neurais (Kokoro/Piper) gerados no PC; voz do navegador como reserva.
- **Reconhecimento de fala**: Web Speech API do navegador → reserva no próprio aparelho (Whisper em WebAssembly, offline, funciona no iPhone) → reserva final: gravar, ouvir e se autoavaliar.
- **IA opcional**: Ollama local (parceiro de conversa e corretor). O app funciona 100% sem ela.

```
index.html  manifest.webmanifest  sw.js  icons/
css/app.css
js/app.js                 boot, rotas, layout, proteção contra erros
js/core/                  lógica pura (testável no Node)
  util.js text.js fsrs.js scoring.js gamify.js session.js stats.js store.js content.js
js/media/                 tts.js stt.js recorder.js sfx.js
js/ui/                    dom.js icons.js
js/views/                 uma tela por arquivo
content/                  fonte do conteúdo (.txt)
data/                     conteúdo compilado (.json)
audio/                    áudios gerados
tools/                    build, servidor, ícones, áudio, publicação
tests/                    unit (node --test) + e2e (Playwright: Chromium e WebKit)
```

## Telas
1. **Boas-vindas / configuração**: nome, meta diária, interesses, nível (zero ou teste).
2. **Teste de nivelamento**: adaptativo A1→C2 (gramática, vocabulário, escuta, leitura).
3. **Início**: ofensiva, nível/XP, meta do dia, **Sessão do dia** (revisão + novo), missões, continuar lição, atalhos, medidor de compreensão.
4. **Trilha**: níveis → módulos → lições + chefão. Bloqueio/desbloqueio progressivo.
5. **Player de lição** (lição, sessão, revisão, chefão): apresentação, gramática em blocos, ouvir e escolher, ler e escolher, escolher o inglês, completar, montar frase, montar ouvindo, digitar, ditado, falar, falar a partir do português, pares.
6. **Praticar**: revisão livre, laboratório de pronúncia, shadowing, diário de fala, conversas, escuta, leitura, escrita, minijogos, modo YouTube, mãos livres.
7. **Conversas por voz** com caminhos diferentes (árvore de diálogo + reconhecimento tolerante).
8. **Escuta**: ditado, compreensão, treino de velocidade, sotaques.
9. **Leitura**: textos por nível, toque na palavra = tradução, áudio, perguntas.
10. **Escrita**: proposta, checklist, corretor offline de erros típicos de brasileiros, resposta modelo.
11. **Minijogos**: rodada relâmpago, montar frases, pares, completar, caça ao erro, ouvido afiado, soletrando.
12. **Modo YouTube**: link + letra/transcrição colada → contexto → sincronizar → ouvir lendo → com tradução → repetir/cantar.
13. **Mãos livres**: português → pausa → inglês → repetir.
14. **Progresso**: habilidades, vocabulário e compreensão, cronograma até o C2, mapa de atividade, conquistas, evolução da fala.
15. **Ajustes**: perfil, tema (sistema/escuro/claro), som, voz, microfone, backup/restauração, instalar app, apagar progresso.

## Motor de aprendizagem
- **FSRS-5** (pesos padrão, retenção 90%). Um cartão por frase. Tipo de exercício sobe com a estabilidade (reconhecer → montar → produzir).
- **Lição**: 6–10 frases novas, cada uma apresentada e praticada 2–3 vezes intercalada; erros voltam no fim.
- **Sessão do dia**: ≥ 55% revisão (vencidos primeiro; se faltar, revisão antecipada dos mais fracos) + próxima lição. Muitos dias fora → modo recuperação.
- **Chefão**: 15 desafios difíceis do módulo, 3 vidas, barra de vida do chefão, crítico ao falar bem.
- **Gamificação**: XP, níveis, ofensiva com escudos, 3 missões diárias, conquistas, sons, confete.

## Trilha (6 níveis × 8 módulos × 6 lições + chefão)
**A1 Iniciante**: 01 Primeiro contato · 02 Pessoas ao redor · 03 Coisas e lugares · 04 Minha rotina · 05 Ele faz assim · 06 Comida e compras · 07 Agora e habilidades · 08 Ontem
**A2 Básico**: 01 Histórias do passado · 02 Planos e futuro · 03 Comparando · 04 Experiências · 05 Regras e conselhos · 06 Pela cidade · 07 Saúde e bem-estar · 08 Conectando ideias
**B1 Intermediário**: 01 Contando histórias · 02 Já, ainda, desde · 03 E se...? · 04 Disseram que... · 05 Voz passiva · 06 Phrasal verbs essenciais · 07 Opiniões · 08 Trabalho e estudo
**B2 Intermediário avançado**: 01 Antes disso · 02 Se eu tivesse... · 03 Deduções · 04 Passiva avançada · 05 Phrasal verbs II · 06 Expressões idiomáticas · 07 Inglês profissional · 08 Argumentando
**C1 Avançado**: 01 Ênfase e inversão · 02 Nuance e cautela · 03 Idioms avançados · 04 Formal x informal · 05 Negócios e negociação · 06 Gírias e fala real · 07 Collocations e formação de palavras · 08 Escrita acadêmica
**C2 Proficiente**: 01 Sutilezas de significado · 02 Estilo e estruturas raras · 03 Humor e ironia · 04 Inglês técnico · 05 Linguagem figurada · 06 Sotaques e variantes · 07 Retórica e persuasão · 08 Maestria

Extras por nível: conversas (restaurante, aeroporto, hotel, direções, médico, amizade, entrevista de emprego, trabalho, gírias, negociação, debate), leituras, áudios de compreensão, propostas de escrita, pacotes temáticos (música, séries, games, esportes, viagem, trabalho, tecnologia, comida), caça ao erro, laboratório de pronúncia (TH, R, H, vogais curtas/longas, finais de palavra, -ed, S inicial, L final, M/N final, schwa, word stress, entonação, fala conectada).

## Testes
- `node --test tests/unit` — FSRS, pontuação, correção de respostas, progresso/XP/ofensiva/missões, sessão, backup/restauração, jogos, tema.
- `node tests/e2e/run.mjs` — Playwright em Chromium e WebKit, tamanhos PC/celular/paisagem, temas escuro/claro, console sem erros, offline, microfone negado, backup corrompido, lição interrompida, muitos dias sem abrir.
- `node tools/build.mjs` — compila e valida todo o conteúdo.

## Tarefas
### Fase 1 — núcleo + começo do A1 ✅
- [x] Ambiente (Git portátil, Playwright), repositório, servidor local, atalho na Área de Trabalho
- [x] Lógica: util, text, fsrs, scoring, gamify, session, stats, store, writecheck
- [x] Mídia: voz do navegador, reconhecimento (com limite de tempo e troca automática), gravação, sons
- [x] Interface: tema claro/escuro, layout PC/celular, ícones, componentes
- [x] Telas: boas-vindas, nivelamento, início, trilha, player (13 tipos), praticar, conversas, escuta, leitura, escrita, 7 jogos, YouTube, mãos livres, pronúncia, shadowing, diário, progresso, ajustes
- [x] Conteúdo: A1 módulos 1–2, nivelamento A1–C2 (48 perguntas), 16 unidades de pronúncia, 3 conversas, 3 leituras, 3 escutas, 5 escritas, 32 erros, 24 diários, dicionário (742)
- [x] PWA offline + ícones (PNG, maskable, apple-touch, ICO)
- [x] 11 testes unitários + e2e (Chromium PC/celular/paisagem, WebKit iPhone, nivelamento, mic negado, offline, backup corrompido, retomada, muitos dias fora) — tudo passando

### Fase 3 — conteúdo A1 → B1 ✅
- [x] A1 módulos 3–8, A2 1–8, B1 1–8 (24 módulos, 144 lições, 1.152 frases)
- [x] 13 conversas, 11 leituras, 9 escutas, 15 escritas, 16 pacotes temáticos (tela “Vocabulário por tema” + card “Para você”), 48 erros
- [x] Dicionário (1.645 entradas, 0 palavras sem tradução) e lista de frequência (~2.000 palavras)
- [x] Validação + testes unitários + e2e completo (Chromium e WebKit) + commit

### Publicação + LEIA-ME
- [x] Reconhecimento offline (Whisper) para iPhone e navegadores sem Web Speech
- [x] Script de publicação no GitHub Pages + guia passo a passo
- [x] LEIA-ME.md completo
- [x] Testes WebKit (Safari) + commit

### Fase 2 — vozes neurais
- [x] Kokoro (EUA/Reino Unido + voz em português); MP3 gerados por script local (tools/gen-audio.py)
- [x] Espelho de pronúncia com curva de entonação
- [x] Mãos livres em faixa contínua (tela apagada)
- [x] Testes + commit

### Fase 4 — conteúdo B2 → C2
- [x] B2, C1, C2 (24 módulos, 1.152 frases) + extras (4 conversas, 6 leituras, 6 escutas, 6 redações, 24 erros)
- [ ] Áudios do novo conteúdo (script rodando no PC; frases sem áudio usam a voz do aparelho)
- [x] Validação + testes + commit

### IA local (opcional)
- [x] Ollama + gemma3:4b (cabe nos 6 GB da GTX 1660 Super) — tools/instalar-ollama.ps1
- [x] Parceiro de conversa e corretor de redação (no PC; explica como ativar quando o Ollama não está ligado)
- [ ] Revisão final, LEIA-ME atualizado, commit

### Multijogador online ranqueado ✅
- [x] Feito conforme MULTIJOGADOR.md (Ranqueada Solo, Ranqueada Dupla, amistosos, robôs, temporadas, adaptação do app)
- [x] Mascote arara-azul **Fafá**: nome e desenho aprovados pelo dono em 16/12/2026 (de lado, no galho, com capelo; ele prefere sobre fundo escuro). Arquivos em `marca/` (fafa.svg + PNGs). No app com expressões (Início, Jogar, partida, fim de lição, amigos); ícone do app não mudou

### Visual estilo rede social ✅
- [x] Abas Início · Aprender (Trilha | Praticar) · Jogar · Amigos · Perfil; bolinhas de atalho; Praticar em cartões; Perfil em grade; chat só com mensagens prontas; textos de tutorial removidos
