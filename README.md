# Sono em Dia

Site para registrar, acompanhar e entender seu sono — com dashboard, estatísticas em gráficos, calendário, metas, planejador de horários, assistente (chatbot) local, FAQ, dicas e central de ajuda.

**Acesse:** https://pablogsantoscontato-ops.github.io/Sono-em-Dia/

## Funcionalidades

- **Boas-vindas** — na primeira visita, uma apresentação em 3 passos explica o site e ajusta a meta.
- **Dashboard** — cartão "Como foi a noite passada?" para registrar em 10 segundos, resumo da última noite, média da semana, meta, sequência e regularidade.
- **Registrar sono** — horário de dormir/acordar (incluindo noites que viram o dia, o mês e o ano), tempo para pegar no sono, despertares e sensação ao acordar. Prévia do cálculo antes de salvar, edição e exclusão com confirmação.
- **Estatísticas** — filtros de período (7/30/90 dias, 6 meses, tudo ou personalizado) e gráficos agregados por dia, semana ou mês.
- **Calendário** — visão mensal colorida pela meta; respeita anos bissextos.
- **Metas e progresso** — meta de horas, horários desejados e acompanhamento.
- **Planejador de Sono** — "que horas dormir", "que horas acordar" e calculadora de intervalo.
- **Assistente do Sono** — chatbot 100% local que responde com base nos seus dados e também age: registra noites ("dormi às 23h e acordei às 7h"), muda a meta, apaga o último registro, baixa seus dados, troca o tema e abre páginas — sempre com confirmação e botão Desfazer. Também disponível como mascote flutuante.
- **Perguntas (FAQ)**, **Dicas** e **Ajuda** — com busca que ignora acentos e filtros por categoria. Nas Dicas, marque "Vou praticar" e acompanhe sua lista.
- **Configurações** — tema claro/escuro/sistema, animações reduzidas, cópia de segurança completa (baixar/restaurar arquivo .json, inclusive arrastando o arquivo), planilha CSV para Excel/Google Planilhas e apagar dados.
- Funciona em **celular e computador**, com **modo claro e escuro**.

## Privacidade

Todos os dados ficam **somente no seu navegador** (localStorage). Nada é enviado para servidores. Use a cópia de segurança em Configurações para guardar ou transferir tudo o que o site cria: noites, metas, preferências, dicas em prática e a conversa com o assistente.

> O Sono em Dia é uma ferramenta de acompanhamento pessoal e não substitui orientação médica.

## Tecnologias

HTML, CSS e JavaScript puro (módulos ES), sem etapa de build. Gráficos com [Chart.js](https://www.chartjs.org/) e fonte [Inter](https://rsms.me/inter/) (ambos incluídos localmente em `vendor/`).

## Rodar localmente

Por usar módulos ES, abra através de um servidor local (não direto pelo arquivo):

```bash
python -m http.server 8000
```

Depois acesse `http://localhost:8000`.

## Publicar no GitHub Pages

1. Envie os arquivos para o repositório (o `index.html` fica na raiz).
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, branch **main** e pasta **/ (root)**.
4. Salve e aguarde alguns minutos; o endereço aparece no topo da página de Pages.

O arquivo `.nojekyll` garante que todos os arquivos sejam servidos como estão.

## Créditos

Desenvolvido por **Pablo Gonçalves Santos** + Claude e outras inteligências artificiais.
