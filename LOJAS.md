# Publicar o Fluente Speak nas lojas

O app já está pronto para ser empacotado. A ferramenta gratuita **PWABuilder** (https://www.pwabuilder.com) transforma o site em app de Android, Windows e iPhone. Basta colar o endereço:

    https://muriloreiss.github.io/fluentespeak/

## O que já está pronto no app

- Ícones (192, 512, maskable) e ícone de loja 1024×1024: `loja/icone-1024.png`
- Imagens de tela: `loja/inicio.png`, `loja/praticar.png`, `loja/progresso.png` (celular) e `loja/computador.png`
- Funciona offline, tem atalhos no ícone e abre em tela cheia (manifesto completo)
- **Excluir conta dentro do app** (obrigatório na Apple e no Google): Configurações → Conta → Excluir minha conta
- Política de privacidade: https://muriloreiss.github.io/fluentespeak/privacidade.html
- Termos de uso: https://muriloreiss.github.io/fluentespeak/termos.html

## Textos da ficha (copiar e colar)

- **Nome:** Fluente Speak
- **Descrição curta (até 80 caracteres):** Aprenda inglês falando: lições curtas, conversa com IA e revisão inteligente.
- **Categoria:** Educação
- **Classificação:** Livre (sem violência, sem compras, sem anúncios). A conversa com IA é moderada pelo Google.
- **Descrição completa:**

  Fale inglês de verdade, do zero à fluência (A1 a C2), em poucos minutos por dia.

  • Sessão do dia: novidades e revisão na medida certa, com metas diárias e sequência de dias.
  • Conversa com IA por voz: fale sobre qualquer assunto e receba correções na hora, em português.
  • Pronúncia: leia em voz alta e receba nota, treine sons difíceis e grave seu diário de fala.
  • Escuta e leitura: ditados, textos com tradução ao toque, músicas e vídeos com letra sincronizada.
  • Revisão inteligente: as frases voltam no momento certo para você não esquecer.
  • Prova de nível todo mês, desafios semanais e ranking com amigos.
  • Funciona sem internet. Sem anúncios.

## Android (Google Play)

1. Crie a conta de desenvolvedor no Google Play Console (taxa única de US$ 25).
2. No PWABuilder, escolha **Android** → Gerar pacote. Use o nome de pacote `io.github.muriloreiss.fluentespeak`. Ele entrega um `.aab` e um arquivo `assetlinks.json`.
3. **Remover a barra de endereço:** o `assetlinks.json` precisa ficar em `https://muriloreiss.github.io/.well-known/assetlinks.json`. Para isso, crie no GitHub um repositório chamado `muriloreiss.github.io` e coloque o arquivo na pasta `.well-known`. Sem isso o app funciona, mas aparece uma barra de navegador no topo.
4. No Play Console, crie o app, envie o `.aab`, preencha a ficha com os textos acima e o link da política de privacidade.
5. **Segurança dos dados** (formulário do Play):
   - Coleta: e-mail (conta, opcional), nome e foto (opcional), progresso de estudo.
   - Não é compartilhado com terceiros para publicidade. Dados criptografados em trânsito. O usuário pode pedir exclusão (dentro do app).
   - Áudio: processado para reconhecimento de voz, não armazenado.
6. Contas pessoais novas precisam de um **teste fechado com 12 testadores por 14 dias** antes de publicar para todos. Chame amigos para instalar pelo link de teste.

## Windows (Microsoft Store)

1. Crie a conta de desenvolvedor no Partner Center (gratuita para pessoa física, confira na hora do cadastro).
2. Reserve o nome "Fluente Speak" no Partner Center e copie os dados de identidade do app.
3. No PWABuilder, escolha **Windows**, cole esses dados e baixe o pacote `.msixbundle`.
4. Envie o pacote, use os mesmos textos, as imagens (incluindo `loja/computador.png`) e o link da privacidade.

## iPhone (App Store)

1. Precisa de **conta Apple Developer (US$ 99 por ano)** e de um **Mac com Xcode**. Sem Mac não é possível enviar.
2. No PWABuilder, escolha **iOS** e baixe o projeto Xcode.
3. No Mac, abra o projeto, use o ícone `loja/icone-1024.png`, entre com a conta Apple e envie pelo Xcode (Product → Archive).
4. No App Store Connect, preencha a ficha, a política de privacidade e as "Etiquetas de privacidade" (mesmas respostas do Google).
5. A Apple costuma recusar apps que são "só um site". O Fluente Speak tem conteúdo offline, exercícios de voz e lembretes, o que ajuda. Se recusarem, responda explicando esses recursos.

Enquanto isso, no iPhone o app já pode ser instalado pelo Safari: Compartilhar → Adicionar à Tela de Início.
