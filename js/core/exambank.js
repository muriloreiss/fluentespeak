// Banco extra da Prova de nível (somado ao do teste de nivelamento). p = enunciado, audio = texto
// ouvido (escuta), o = opções, a = índice da correta. Inclui leitura curta e escuta em todos os níveis.
export const EXAM = {
  A1: [
    { p: 'My brother ___ two children.', o: ['has', 'have', 'is', 'are'], a: 0 },
    { p: 'Read: "The shop opens at 9 and closes at 6." When does the shop close?', o: ['At 6', 'At 9', 'At 3', 'At 12'], a: 0 },
    { p: 'O que você ouviu?', audio: 'Can I have a glass of water, please?', o: ['Pode me dar um copo de água, por favor?', 'Onde fica o banheiro, por favor?', 'Quanto custa a água?'], a: 0 },
    { p: 'There ___ a cat under the table.', o: ['is', 'are', 'am', 'be'], a: 0 },
    { p: 'Choose the opposite of "cold".', o: ['hot', 'tall', 'new', 'early'], a: 0 },
    { p: 'O que perguntaram?', audio: 'What time is it?', o: ['Que horas são?', 'Que dia é hoje?', 'Quanto tempo falta?'], a: 0 }
  ],
  A2: [
    { p: 'We ___ dinner when the phone rang.', o: ['were having', 'had', 'are having', 'have'], a: 0 },
    { p: 'This book is ___ than the film.', o: ['more interesting', 'most interesting', 'interestinger', 'interesting'], a: 0 },
    { p: 'Read: "Tom missed the bus, so he walked to work and arrived late." Why was Tom late?', o: ['He missed the bus.', 'He was sick.', 'He woke up late.', 'His car broke down.'], a: 0 },
    { p: 'O que a pessoa vai fazer?', audio: "I'm going to visit my grandparents this weekend.", o: ['Visitar os avós no fim de semana', 'Viajar a trabalho amanhã', 'Receber os avós em casa hoje'], a: 0 },
    { p: 'I have lived here ___ 2019.', o: ['since', 'for', 'from', 'during'], a: 0 },
    { p: '"Could you turn ___ the music? It\'s too loud."', o: ['down', 'up', 'off from', 'over'], a: 0 }
  ],
  B1: [
    { p: 'If I ___ more time, I would learn to play the guitar.', o: ['had', 'have', 'would have', 'will have'], a: 0 },
    { p: 'The report ___ by the manager yesterday.', o: ['was written', 'wrote', 'has written', 'was writing'], a: 0 },
    { p: 'Read: "Although the hotel was expensive, the service was disappointing." What does the writer think?', o: ['The service was not good enough for the price.', 'The hotel was cheap and good.', 'The service was excellent.', 'The hotel was full.'], a: 0 },
    { p: 'Qual é o problema?', audio: "I'm afraid I can't make it to the meeting. My train has been delayed.", o: ['O trem atrasou e a pessoa não vai à reunião', 'A reunião foi cancelada', 'A pessoa esqueceu a reunião'], a: 0 },
    { p: 'She asked me where ___.', o: ['I lived', 'did I live', 'do I live', 'I do live'], a: 0 },
    { p: '"I\'m looking forward ___ you."', o: ['to seeing', 'to see', 'seeing', 'for seeing'], a: 0 }
  ],
  B2: [
    { p: 'By the time we arrived, the film ___.', o: ['had already started', 'already started', 'has already started', 'was already starting'], a: 0 },
    { p: 'I wish I ___ that comment. It upset her.', o: ["hadn't made", "didn't make", "wouldn't make", "haven't made"], a: 0 },
    { p: 'Read: "The new policy, which was introduced without consulting staff, has been met with widespread criticism." How did people react?', o: ['Many people criticised it.', 'Staff suggested it.', 'Nobody noticed it.', 'It was welcomed by everyone.'], a: 0 },
    { p: 'O que o falante sugere?', audio: "If I were you, I'd take the job. You can always change your mind later.", o: ['Aceitar o emprego, porque dá para mudar de ideia depois', 'Recusar o emprego por enquanto', 'Pedir um salário maior antes de decidir'], a: 0 },
    { p: 'The meeting has been ___ until next week.', o: ['put off', 'put out', 'put up', 'put on'], a: 0 },
    { p: 'Not only ___ late, but he also forgot the documents.', o: ['did he arrive', 'he arrived', 'he did arrive', 'arrived he'], a: 0 }
  ],
  C1: [
    { p: 'Had I known about the traffic, I ___ earlier.', o: ['would have left', 'would leave', 'had left', 'left'], a: 0 },
    { p: 'The proposal was rejected on the ___ that it was too expensive.', o: ['grounds', 'reasons', 'basis of', 'causes'], a: 0 },
    { p: 'Read: "Her account of events, while compelling, does not quite square with the evidence." What does the writer suggest?', o: ['Her story does not fully match the evidence.', 'Her story is boring.', 'The evidence proves she is right.', 'She refused to give an account.'], a: 0 },
    { p: 'Qual é a atitude do falante?', audio: "Frankly, I'm not convinced. The figures look good on paper, but I'd want to see how it works in practice.", o: ['Cético: quer ver funcionar na prática', 'Totalmente convencido pelos números', 'Indiferente ao projeto'], a: 0 },
    { p: 'It is high time the government ___ action on this issue.', o: ['took', 'takes', 'has taken', 'will take'], a: 0 },
    { p: 'She is widely regarded ___ one of the best surgeons in the country.', o: ['as', 'like', 'to be as', 'for'], a: 0 }
  ],
  C2: [
    { p: 'Little ___ that the decision would cost him his career.', o: ['did he realise', 'he realised', 'he did realise', 'realised he'], a: 0 },
    { p: 'The minister\'s remarks were seen as a thinly ___ attack on her rival.', o: ['veiled', 'covered', 'hidden', 'masked'], a: 0 },
    { p: 'Read: "The novel eschews tidy resolutions, leaving the reader to grapple with its moral ambiguities." What does the novel do?', o: ['It avoids simple endings and leaves moral questions open.', 'It explains every moral question clearly.', 'It has a happy, tidy ending.', 'It avoids moral themes entirely.'], a: 0 },
    { p: 'O que o falante quer dizer?', audio: "Let's not throw the baby out with the bathwater. The system has flaws, but scrapping it altogether would be a mistake.", o: ['Corrigir os defeitos sem descartar o sistema inteiro', 'Abandonar o sistema imediatamente', 'O sistema não tem nenhum problema'], a: 0 },
    { p: 'Were the plan ___ fail, we would need an alternative.', o: ['to', 'for', 'that', 'it'], a: 0 },
    { p: 'His explanation was so ___ that nobody could follow it.', o: ['convoluted', 'concise', 'candid', 'cogent'], a: 0 }
  ]
};
