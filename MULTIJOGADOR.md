# Multijogador online e ranqueado — especificação

> **Situação:** produzido e publicado em 16/12/2026 (pedido do dono: "entregue tudo completo"). Testes: tests/online/rules.mjs e tests/online/e2e.mjs (Chrome e Safari, 4 jogadores no simulador).
> Decisões que ainda são do dono estão em **Decisões pendentes** no fim deste arquivo.

## Objetivo
Jogar qualquer um dos 10 minijogos com outras pessoas, ao vivo, como uma partida ranqueada de jogo de verdade: cada pessoa cai com gente do mesmo nível, sobe e desce de divisão, joga sozinha (1 contra 1) ou em dupla (2 contra 2). O app se adapta por inteiro: não é só uma tela nova, o nível das perguntas, os avisos, a revisão e o perfil passam a levar as partidas em conta.

## Modos

| Modo | Quem joga | Conta para o ranking? | Como começa |
|---|---|---|---|
| **Ranqueada Solo** | 1 contra 1 | Sim (ranking Solo) | Fila; o app acha alguém do mesmo nível |
| **Ranqueada Dupla** | 2 contra 2 | Sim (ranking Dupla) | Só **uma dupla formada** entra na fila (ver abaixo) |
| **Amistoso com amigo** | 1 contra 1 ou 2 contra 2 | Não | Convite pela lista de amigos ou por link |
| **Contra robô** | Você contra 1 robô | Não | Na hora |
| **Amigos contra robôs** | Você + amigo contra 2 robôs | Não | Convite + começar |

- Robô aparece **sempre** identificado como robô (nome, ícone e selo "Robô"). Nunca finge ser gente.
- Partida com robô nunca conta para o ranking.

### Como a dupla é formada (2 contra 2 ranqueada)
Para entrar na fila da Ranqueada Dupla é preciso ter uma dupla. Ela pode nascer de dois jeitos:
1. **Dupla com amigo:** você convida um amigo, ele aceita, a dupla entra na fila junto.
2. **Procurar parceiro:** quem está sozinho entra em "Procurar parceiro"; o app junta duas pessoas de nível parecido numa dupla e essa dupla entra na fila.

Na fila, uma dupla pode cair contra **outra dupla de amigos** ou contra **uma dupla formada por duas pessoas aleatórias**. Para ficar justo, dupla de amigos (que combina melhor) ganha um pouco menos de pontos ao vencer uma dupla aleatória e perde um pouco mais ao perder para ela.

## Nível e ranking
- Cada pessoa tem uma **nota de habilidade** escondida (sistema tipo Elo/Glicko) separada para Solo e Dupla, e uma **divisão** visível.
- **Nota inicial vem do nível de inglês** da pessoa (teste de nivelamento / lições concluídas): quem está no A1 começa contra iniciantes, quem está no B2 começa contra intermediários-avançados.
- **5 partidas de colocação** no começo: a nota se mexe mais rápido até achar o lugar certo.
- Divisões com subdivisões (ex.: Divisão X I, II, III) e pontos de divisão (0–100) por vitória/derrota. Nomes das divisões: **decisão do dono**.
- **Temporadas** (sugestão: a cada 2 meses): a nota volta parcialmente para o meio, recompensa de fim de temporada (selo no perfil, moldura do avatar).
- Diferença de pontos ganhos/perdidos depende da força do adversário (ganhar de alguém mais forte vale mais).

## Busca de partida (matchmaking)
- A fila procura alguém com nota próxima e **janela que alarga com o tempo**: ±100 nos primeiros 10 s, ±200 até 25 s, ±400 depois.
- Ninguém na janela em ~45 s: o app avisa e oferece **jogar contra robô enquanto espera** (a busca continua e chama a pessoa quando achar).
- Não junta a mesma dupla de pessoas duas vezes seguidas se houver outra opção.
- Tela de fila mostra tempo esperando, quantas pessoas online no nível e botão de cancelar.

## A partida
- Antes de começar: tela de confronto (avatares, divisões, mascote), contagem 3-2-1.
- **Minijogo:** sorteado entre os 10 (ou rotação semanal "jogo da semana"); na Dupla, cada time vê o mesmo jogo.
- **Perguntas adaptadas ao nível da partida:** o nível de inglês é calculado pela nota média dos jogadores e as frases vêm do conteúdo daquele nível (A1…C2). Todos recebem **as mesmas perguntas na mesma ordem** (semente compartilhada).
- **Pontos:** acerto + bônus de velocidade + sequência de acertos. Na Dupla, o placar do time é a soma dos dois.
- **Placar ao vivo:** barra de cada jogador/time subindo na hora; reações rápidas prontas (👏 🔥 😮 GG). **Sem chat livre** (protege menores e evita ofensas).
- Duração curta: 60–120 s por partida.
- **Resultado:** quem ganhou, pontos de divisão ganhos/perdidos, frases que você errou (com botão "revisar"), revanche (amistoso) e "jogar de novo" (fila).

### Quedas de conexão e abandono
- Caiu a internet: 15 s para voltar sem perder a partida.
- Abandonar ranqueada conta como derrota e dá um tempo de espera curto para a próxima fila (aumenta se repetir).
- Na Dupla, se o parceiro cai, um robô assume o lugar dele até ele voltar, e a derrota do time pesa menos para quem ficou.

## Como o resto do app se adapta (funcionalidade, não só tela)
- **Revisão:** frases erradas nas partidas entram nas revisões (FSRS) e em "Minhas frases" com origem "Partida online".
- **Nível de inglês ↔ nota:** subir de nível nas lições sobe a nota inicial de novas temporadas; a nota das partidas ajuda a sugerir a próxima lição/prova de nível.
- **Missões e conquistas:** novas missões ("vença 2 partidas", "jogue uma Dupla com um amigo") e conquistas de divisão.
- **Avisos (notificação):** "Ana te chamou para uma partida", "seu parceiro de dupla está online", "faltam 3 dias para acabar a temporada". Nunca mais de 1 aviso de partida por dia sem a pessoa pedir.
- **Perfil:** divisão Solo e Dupla, histórico das últimas partidas, taxa de vitória, melhor jogo, parceiros frequentes.
- **Amigos:** status "online agora" / "jogando", botão "chamar para partida" e "formar dupla".
- **Jogos (aba):** nova seção "Online" no topo com Ranqueada Solo, Ranqueada Dupla e Amistoso.
- **Liga semanal existente:** XP das partidas continua contando para a liga semanal.

## Segurança e justiça
- Cada jogador só escreve no próprio lugar da partida (regras do banco).
- **Nota/divisão nunca é escrita pelo próprio aparelho.** Os dois lados enviam o resultado; um processo confiável confere (as respostas certas são conhecidas pela semente) e só então aplica os pontos. Ver decisão pendente "Servidor".
- Tempo de resposta impossível (ex.: < 300 ms em todas) marca a partida para não contar.
- Denunciar e bloquear jogador; bloqueado nunca cai na mesma partida.
- Nome de jogador passa pelo mesmo filtro de nomes já usado em Amigos.

## Parte técnica (resumo)
- **Tempo real:** Firebase **Realtime Database** pela API REST com streaming (`EventSource`), sem SDK e sem framework — combina com o resto do app. O Firestore atual (REST sem tempo real) continua para progresso, amigos e ligas.
- Estrutura: `/queue/{modo}/{faixa}/{uid}`, `/parties/{id}` (duplas), `/matches/{id}` (jogadores, semente, placar, estado), `/presence/{uid}`.
- Plano grátis (Spark) aguenta **100 conexões ao mesmo tempo**; acima disso precisa do plano pago por uso (Blaze).
- Testes: Playwright com 2 e 4 navegadores ao mesmo tempo (fila, partida, queda de conexão, abandono, dupla aleatória, robô).

## Ordem de produção sugerida
1. **Base ao vivo:** Realtime Database, presença online, partida amistosa 1 contra 1 com amigo + contra robô.
2. **Ranqueada Solo:** nota, colocação, divisões, fila com janela, histórico.
3. **Dupla:** formar dupla com amigo, "procurar parceiro", Ranqueada Dupla, amigos contra robôs, 2 contra 2 amistoso.
4. **Temporadas, missões, conquistas e avisos** ligados às partidas.

Estimativa: 1 → ~6 h · 2 → ~5 h · 3 → ~6 h · 4 → ~3 h (total ~20 h).

## Decisões pendentes (do dono)
- **Servidor para conferir resultados:**
  - (a) **Grátis:** o robô do GitHub (o mesmo dos lembretes) confere e aplica os pontos; a divisão atualiza em até ~15 min ("pontos pendentes" aparece na hora).
  - (b) **Na hora e mais seguro:** Cloud Functions do Firebase, exige o plano Blaze (pago por uso; com poucos usuários costuma ficar em centavos, mas precisa de cartão cadastrado).
- **Nomes das divisões** (identidade do app).
- ~~Mascote~~ decidido: arara-azul **Fafá**, desenho aprovado em `marca/fafa.svg`. Ela aparece na tela de confronto e no resultado.
- Duração da temporada (sugestão: 2 meses).
