/* Conteúdo da página Dicas — hábitos que ajudam a dormir melhor.
   Para adicionar: inclua um objeto { id, cat, t, d, passo }. */
export const CATEGORIAS = [
  { id: 'telas', nome: 'Celular e telas', icone: 'celular' },
  { id: 'quarto', nome: 'Ambiente do quarto', icone: 'quarto' },
  { id: 'rotina', nome: 'Rotina e horários', icone: 'calendario' },
  { id: 'exercicio', nome: 'Exercícios', icone: 'corrida' },
  { id: 'alimentacao', nome: 'Alimentação e bebidas', icone: 'cafe' },
  { id: 'luz', nome: 'Luz natural', icone: 'sol' },
  { id: 'relaxamento', nome: 'Relaxamento', icone: 'folha' },
];

export const DICAS = [
  { id: 'd1', cat: 'telas', t: 'Deixe o celular longe da cama', d: 'Com o celular ao alcance, é fácil "só olhar uma mensagem" e perder o sono.', passo: 'Carregue o celular fora do quarto (ou longe da cama) e use um despertador comum.' },
  { id: 'd2', cat: 'telas', t: 'Use o modo noturno à noite', d: 'A luz amarelada e o brilho reduzido deixam a tela menos estimulante.', passo: 'Programe o modo noturno para ligar automaticamente 2 horas antes de dormir e reduza o brilho.' },
  { id: 'd3', cat: 'telas', t: 'Desligue as telas cerca de 1 hora antes', d: 'Vídeos, jogos e redes sociais mantêm a mente ativa.', passo: 'Crie um alarme "hora de desligar" e troque a tela por leitura em papel ou música calma.' },
  { id: 'd4', cat: 'telas', t: 'Silencie notificações à noite', d: 'Sons e vibrações podem interromper o sono, mesmo que você não perceba.', passo: 'Ative o modo "Não perturbe" do horário de dormir até o de acordar.' },
  { id: 'd5', cat: 'quarto', t: 'Mantenha o quarto escuro', d: 'A escuridão ajuda o corpo a entender que é hora de dormir.', passo: 'Use cortina que bloqueie a luz ou uma máscara de dormir e cubra luzes de aparelhos.' },
  { id: 'd6', cat: 'quarto', t: 'Reduza o barulho', d: 'Ruídos repentinos podem causar despertares durante a noite.', passo: 'Experimente protetores auriculares ou um som constante e suave (como um ventilador).' },
  { id: 'd7', cat: 'quarto', t: 'Temperatura agradável', d: 'Um quarto levemente fresco costuma ser mais confortável para dormir.', passo: 'Ajuste roupas de cama e ventilação para não sentir calor nem frio à noite.' },
  { id: 'd8', cat: 'quarto', t: 'Cama é para dormir', d: 'Trabalhar ou estudar na cama faz o cérebro associá-la a atividade.', passo: 'Leve trabalho, estudos e séries para outro lugar da casa.' },
  { id: 'd9', cat: 'rotina', t: 'Horários parecidos todos os dias', d: 'A regularidade ajuda o corpo a sentir sono e acordar nos horários certos.', passo: 'Defina horários nas Metas e tente variar no máximo cerca de 1 hora, inclusive no fim de semana.' },
  { id: 'd10', cat: 'rotina', t: 'Evite sonecas longas no fim da tarde', d: 'Cochilos longos e tardios reduzem o sono à noite.', passo: 'Se precisar cochilar, limite a 20–30 minutos e antes das 15h.' },
  { id: 'd11', cat: 'rotina', t: 'Crie um ritual de desaceleração', d: 'Uma sequência repetida antes de dormir sinaliza que o dia acabou.', passo: 'Escolha 2 ou 3 passos fixos: banho morno, escovar os dentes e ler 10 minutos.' },
  { id: 'd12', cat: 'rotina', t: 'Planeje a hora de deitar', d: 'Saber o horário ideal facilita cumprir a meta.', passo: 'Use o Planejador de Sono: informe a hora de acordar e veja quando deitar.' },
  { id: 'd13', cat: 'exercicio', t: 'Pratique atividade física regularmente', d: 'Movimentar-se durante o dia costuma favorecer o sono à noite.', passo: 'Comece com caminhadas de 20–30 minutos na maioria dos dias.' },
  { id: 'd14', cat: 'exercicio', t: 'Evite treinos intensos perto de dormir', d: 'Exercício muito puxado à noite pode deixar o corpo agitado.', passo: 'Termine treinos intensos algumas horas antes de deitar; à noite, prefira alongamentos.' },
  { id: 'd15', cat: 'alimentacao', t: 'Corte a cafeína no fim do dia', d: 'O efeito da cafeína dura várias horas.', passo: 'Evite café, chá-preto, refrigerantes de cola e energéticos a partir do meio da tarde.' },
  { id: 'd16', cat: 'alimentacao', t: 'Jantar leve', d: 'Refeições pesadas perto de deitar podem causar desconforto.', passo: 'Faça a última refeição maior 2 a 3 horas antes de dormir.' },
  { id: 'd17', cat: 'alimentacao', t: 'Cuidado com o álcool', d: 'Pode dar sono no início, mas tende a deixar o sono mais fragmentado.', passo: 'Evite bebidas alcoólicas perto da hora de dormir.' },
  { id: 'd18', cat: 'alimentacao', t: 'Hidrate-se durante o dia', d: 'Beber muita água logo antes de deitar pode fazer você acordar para ir ao banheiro.', passo: 'Distribua a água ao longo do dia e reduza perto da hora de dormir.' },
  { id: 'd19', cat: 'luz', t: 'Pegue luz natural pela manhã', d: 'A luz da manhã ajuda a manter o relógio do corpo em dia.', passo: 'Abra a janela ou faça uma caminhada curta nos primeiros 30–60 minutos após acordar.' },
  { id: 'd20', cat: 'luz', t: 'Luzes mais baixas à noite', d: 'Ambientes muito iluminados à noite mantêm o corpo em modo "dia".', passo: 'Depois do jantar, use luzes indiretas e mais amareladas em casa.' },
  { id: 'd21', cat: 'relaxamento', t: 'Respiração tranquila', d: 'Respirar devagar ajuda a acalmar o corpo e a mente.', passo: 'Inspire por 4 segundos, segure 2 e solte por 6. Repita por alguns minutos.' },
  { id: 'd22', cat: 'relaxamento', t: 'Alongamento leve', d: 'Soltar a tensão do corpo facilita o relaxamento.', passo: 'Faça 5 minutos de alongamentos suaves de pescoço, ombros e costas antes de deitar.' },
  { id: 'd23', cat: 'relaxamento', t: 'Esvazie a mente no papel', d: 'Anotar pendências reduz a vontade de ficar pensando nelas na cama.', passo: 'Mantenha um caderno ao lado e escreva as tarefas do dia seguinte antes de dormir.' },
  { id: 'd24', cat: 'relaxamento', t: 'Leitura leve', d: 'Um livro tranquilo é uma boa transição para o sono.', passo: 'Leia em papel, com luz suave, por 10 a 20 minutos.' },
];
