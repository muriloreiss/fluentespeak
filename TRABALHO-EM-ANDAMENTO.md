# CONCLUÍDO (16/12/2026): entrega 2 publicada na versão 0c957e02, conferida no ar; regras do Firestore e do banco em tempo real publicadas.

# Entrega 2 em andamento (pedido do dono em 16/12/2026: "APROVADO A TUDO", sem erros)

> Arquivo de passagem de trabalho. Se uma sessão parar (créditos/limite), a próxima lê ISTO e continua do primeiro item não marcado.
> Regras do dono: trabalhar sozinho, decidir pela melhor qualidade, economizar créditos, **entregar tudo junto (publicar uma vez só, no fim)**, nunca dizer que está pronto sem testar, responder em português, progresso do usuário nunca pode se perder (mesclar, nunca substituir; todo campo novo do estado precisa entrar em defaultState, sanitize e mergeStates em js/core/store.js).
> Commits locais a cada etapa; **não publicar** (tools/publicar.ps1) antes de tudo pronto e testado.
> A entrega 1 (online ranqueado, chat, Fafá, visual novo) já está no ar desde 16/12 (versão 77e3e59c).

## O que entra (tudo que eu tinha proposto e ainda faltava)
1. Ícone do app com a Fafá no fundo escuro (o dono gostou mais dela no fundo escuro). Gerar todos os tamanhos com tools/icons.mjs.
2. Salvar palavras: no balão de tradução ao tocar numa palavra, botão "Salvar" → vira frase de revisão (id sv:…), aparece em Minhas frases ("Palavras salvas").
3. Meus erros: guardar o que a pessoa erra nos exercícios (state.miss) e um treino só com isso (startReview com esses ids). Some depois de 2 acertos.
4. Início vivo: tocar no anel de hoje abre o resumo do dia; tocar num dia do calendário da sequência mostra o que foi feito naquele dia (novo state.hist por dia).
5. Novidades dos amigos (feed) com reações na aba Amigos; quem recebe reação é avisado.
6. Dupla de estudo: sequência em dupla (dias em que os dois estudaram) e meta da semana em dupla no chat/lista de amigos.
7. Desafio com qualquer minijogo (assíncrono: eu jogo agora, o amigo joga depois as mesmas frases).
8. Duelo de pronúncia: minijogo novo "Fala rápida" (microfone), fora da ranqueada.
9. Avisos úteis pelo robô: convite/mensagem/desafio com o app fechado, resumo da semana no domingo, aviso de risco de cair na liga.
10. Certificado de nível depois da prova (imagem para salvar/compartilhar).
11. Polimento: comemoração de nível e de sequência com a Fafá, vibração leve nos acertos (Android).

Fora (precisa do dono): planos de assinatura (conta de pagamento), login com Google (só dá para testar com a conta real dele no celular), página de apresentação.

## Etapas (marcar [x] com o hash do commit)
- [x] 1. Ícone
- [x] 2. Salvar palavras
- [x] 3. Meus erros
- [x] 4. Início vivo (resumo do dia + calendário)
- [x] 5. Feed dos amigos + reações (regras RTDB novas: feed, days, chal)
- [x] 6. Dupla de estudo
- [x] 7. Desafio assíncrono (e71c9a7; online e2e 9/9, regras 74/74; regras RTDB novas AINDA NÃO publicadas no console)
- [x] 8. Fala rápida (b640d80; teste --games rodando)
- [x] 9. Avisos do robô (b640d80; testado com Firestore simulado; FALTA publicar tools/firestore.rules no console por causa dos tipos novos de aviso)
- [x] 10. Certificado (103c7af)
- [x] 11. Polimento (103c7af)
- [x] 12. Testes (unit, e2e completo, online Chrome e Safari, regras) e publicar regras RTDB + app

## Registro
- 16/12: início da entrega 2.
- 16/12 (limite de uso atingido): 1–4 feitos (0543be7 + commit seguinte). 5–7 EM ANDAMENTO: já escritos js/online/feed.js (feed, reações, dupla, desafio), js/views/chal.js, regras novas feed/days/chal em tools/database.rules.json (AINDA NÃO testadas nem publicadas), ganchos em app.js/run.js/match.js. FALTA: telas em social.js (seção Novidades com reações + 🔥 dupla nas linhas), chat.js (faixa da dupla, cartões chal/chalr, opção Desafio no menu Jogar), CSS (.ch-target, .ch-duo, feed), testes em tests/online/rules.mjs e e2e.mjs para feed/days/chal; depois etapas 8–12.
