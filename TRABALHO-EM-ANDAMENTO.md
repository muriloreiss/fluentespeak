# CONCLUÍDO (16/12/2026): publicado na versão 77e3e59c, conferido no ar.

# Entrega grande em andamento (pedido do dono em 16/12/2026)

> Arquivo de passagem de trabalho. Se uma sessão parar (créditos/limite), a próxima lê ISTO e continua do primeiro item não marcado.
> Regras do dono: trabalhar sozinho, decidir pela melhor qualidade, economizar créditos, **entregar tudo junto (publicar uma vez só, no fim)**, nunca dizer que está pronto sem testar, responder sempre em português, progresso do usuário nunca pode se perder (mesclar, nunca substituir).
> Commits locais a cada etapa; **não publicar** (tools/publicar.ps1) antes de tudo pronto e testado.

## O que o dono pediu
1. **Online como rankeada** (spec completa em MULTIJOGADOR.md): Ranqueada Solo 1x1 por nível; Ranqueada Dupla 2x2 (só dupla formada puxa a fila; pode cair contra dupla formada ou contra 2 pessoas aleatórias que formam dupla); amistoso com amigo; contra robô; amigos x robôs.
2. **Votação do modo** dentro da partida (muito importante): no lobby da partida todos votam no minijogo; maioria vence, empate decidido pela semente.
3. **Chat só com mensagens prontas** (proteção sem ficar chato), lista bem completa: convites ("Vamos jogar?", "Está disponível?", "Bora uma partida de {modo}?"), lobby, reações na partida, pós-jogo, amizade/estudo. Mensagens em inglês com tradução (ensina enquanto conversa). Chat entre amigos (conversas) e dentro da partida.
4. **Organização e visual tipo rede social**: fácil de achar tudo sem precisar de busca; bonito, interativo, fora do padrão; menos complexidade visível ("você só trabalha com maximalismo" = crítica). Tirar textos com cara de tutorial. Preparar a navegação para receber funções novas.
5. **Fafá** (arara-azul, desenho aprovado em marca/fafa.svg) dentro do app com expressões. Ícone do app NÃO muda sem o dono pedir.

## Decisões tomadas (por mim, dono pediu para eu decidir)
- Tempo real: **Firebase Realtime Database** (REST + EventSource, sem SDK), plano grátis Spark. Auth: `?auth=<idToken>`.
- Ranking validado por **regras do banco** (sem servidor pago): delta limitado, uma aplicação por partida, só quem jogou, partida terminada. Pontos aparecem na hora.
- Divisões: Bronze, Prata, Ouro, Platina, Diamante, Mestre (I, II, III). Nome trocável depois.
- Temporada de 2 meses. Colocação: 5 partidas. Nota inicial pelo nível de inglês.
- Partida: lobby com votação (4 opções, 12 s) → 1 rodada de 75 s do minijogo escolhido com as mesmas frases (semente) → resultado com pontos de divisão, revanche/jogar de novo.
- Robôs sempre identificados como robô; partida com robô não vale ranking.
- Abas novas: Início (feed + "stories") · Aprender (Trilha | Praticar) · Jogar (botão central) · Amigos (conversas, ranking, amigos) · Perfil.

## Etapas (marcar [x] ao concluir, com o hash do commit)
- [x] 1. Banco em tempo real ativado no console (fluente-2027-default-rtdb, us-central1) + regras publicadas (16/12)
- [x] 2. js/rt.js: cliente RTDB (get/set/patch/stream com token, presença)
- [x] 3. Fila e partidas: js/online/* (matchmaking solo/dupla, lobby, votação, sincronização de placar, robôs, abandono/queda)
- [x] 4. Motor dos jogos com modo online (pool compartilhado, semente, tempo, placar ao vivo)
- [x] 5. Ranking: nota, colocação, divisões, temporada, histórico, tela de ranking
- [x] 6. Chat de mensagens prontas + convites + presença na lista de amigos
- [x] 7. Fafá: js/ui/fafa.js (expressões + animações) e lugares no app
- [x] 8. Nova navegação e visual (Início feed/stories, Aprender, Jogar, Amigos, Perfil), sem textos de tutorial
- [x] 9. Testes: unitários + e2e completo + e2e com 2 e 4 navegadores online
- [x] 10. Publicar uma vez, conferir no ar, avisar o dono com o resumo

## Registro
- 16/12: online completo e testado no simulador (tests/online/e2e.mjs: 7/7 ok; tests/online/rules.mjs: regras ok). Nova navegação, Praticar, Início, Perfil, Jogar, Amigos, chat e Fafá escritos. Falta: atualizar tests/e2e/run.mjs para a navegação nova, tirar textos de tutorial restantes, Fafá no fim da lição, publicar regras do RTDB, publicar o app.
- 16/12: início. Previsão dada ao dono: ~30 h de trabalho.
