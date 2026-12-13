# Sono em Dia

Site para registrar, acompanhar e entender seu sono — com dashboard, estatísticas em gráficos, calendário, metas, planejador de horários, assistente (chatbot) local, FAQ, dicas e central de ajuda.

**Acesse:** https://pablogsantoscontato-ops.github.io/Sono-em-Dia/

## Funcionalidades

- **Boas-vindas** — na primeira visita, uma apresentação em 3 passos explica o site e ajusta a meta.
- **Dashboard** — cartão "Como foi a noite passada?" para registrar em 10 segundos, resumo da última noite, média da semana, meta, sequência e regularidade.
- **Registrar sono** — horário de dormir/acordar (incluindo noites que viram o dia, o mês e o ano), tempo para pegar no sono, despertares e sensação ao acordar. Prévia do cálculo antes de salvar, edição e exclusão com confirmação.
- **Estatísticas** — períodos de 7 dias a 30 anos (e personalizado), navegação entre períodos, zoom ao tocar numa barra e agrupamento automático por dia, semana, mês ou ano conforme a largura da tela.
- **Calendário** — visão mensal colorida pela meta; respeita anos bissextos.
- **Metas e progresso** — meta de horas, horários desejados e acompanhamento.
- **Planejador de Sono** — "que horas dormir", "que horas acordar" e calculadora de intervalo.
- **Assistente do Sono** — chatbot 100% local que responde com base nos seus dados e também age: registra noites com horários em qualquer ordem e sem "h" ou ":" (ex.: "Dormi às 23:00 e acordei às 07:00"; também entende "23 às 7" ou "acordei 9 dormi 1"), confirmando antes de salvar, muda a meta, apaga o último registro, baixa seus dados, troca o tema e abre páginas — sempre com confirmação e botão Desfazer. Também disponível como mascote flutuante.
- **Perguntas (FAQ)**, **Dicas** e **Ajuda** — com busca que ignora acentos e filtros por categoria. Nas Dicas, marque "Vou praticar" e acompanhe sua lista.
- **Conta** — cadastro com confirmação por e-mail, login, recuperação e troca de senha, troca de e-mail, sessão persistente e indicador de sincronização.
- **Configurações** — tema claro/escuro/sistema, animações reduzidas, cópia de segurança completa (baixar/restaurar arquivo .json, inclusive arrastando o arquivo), planilha CSV para Excel/Google Planilhas e apagar dados.
- Funciona em **celular e computador**, com **modo claro e escuro**.

## Privacidade e dados

Os dados ficam na **sua conta** (Supabase/Postgres), protegidos por Row Level Security: cada pessoa só consegue ler e alterar as próprias noites, metas e conversa. O navegador guarda uma cópia das noites (IndexedDB) para abrir rápido: a cada visita só o que mudou é baixado da conta. Sem internet, as alterações ficam na fila e são enviadas quando a conexão voltar. Sair da conta apaga a cópia. A cópia de segurança (.json) e a planilha (.csv) continuam disponíveis em Configurações.

> O Sono em Dia é uma ferramenta de acompanhamento pessoal e não substitui orientação médica.

## Tecnologias

JavaScript (módulos ES) com [Vite](https://vite.dev/), [Supabase](https://supabase.com/) (Auth + Postgres), [Chart.js](https://www.chartjs.org/) carregado sob demanda, fontes Bricolage Grotesque e Instrument Sans (Fontsource). Testes com `node:test`, Playwright e axe-core.

### Estrutura

| Pasta | Conteúdo |
|---|---|
| `js/config/` | Leitura das variáveis de ambiente |
| `js/servicos/` | Cliente Supabase, autenticação, acesso ao banco e fila de sincronização |
| `js/auth/` | Telas de entrar, cadastrar, confirmar e recuperar senha |
| `js/armazenamento.js` | Estado em memória (fonte: banco) com a mesma API usada pelas páginas |
| `js/calculos.js`, `js/graficos.js` | Cálculos, agregação e desenho dos gráficos |
| `js/paginas/`, `js/componentes/` | Páginas e componentes de interface |
| `supabase/migrations/` | Esquema, RLS e gatilhos do banco |

### Estrutura do banco (modelo do Proficiency Study)

- `perfis`: um por conta (nome, metas, preferências). Criado no cadastro por gatilho.
- `registros_sono`: uma noite por linha. Excluir só marca `apagado = true` (e limpa a observação), para os outros aparelhos também removerem. Uma noite por data, contando só as não apagadas.
- `ajustes`: chave → valor JSON (tema, animações). Segue a conta em qualquer aparelho.
- `conversas_assistente`: histórico do assistente.
- `excluir_minha_conta()`: a pessoa exclui a própria conta e tudo o que está nela.
- `limpar_registros_apagados()`: roda todo dia às 03:30 UTC pelo `pg_cron` e remove de vez noites apagadas há mais de 30 dias.
- Leitura incremental: o app pede só as linhas com `atualizado_em` depois do último cursor (com 2 min de sobreposição), em páginas por `(atualizado_em, id)`. Cópia local com mais de 25 dias é relida por inteiro.
- Tudo com RLS por `auth.uid()`.
| `tests/` | Testes unitários (`unit/`) e de ponta a ponta (`e2e/`) |

## Configurar o Supabase

1. Crie um projeto e aplique os arquivos de `supabase/migrations/` em ordem (SQL Editor ou `supabase db push`).
2. O endereço e a chave **publicável** do Supabase já estão em `js/config/ambiente.js` (como no Proficiency Study). Para usar outro projeto, troque ali ou crie um `.env` (veja `.env.example`). **Nunca** use a `service_role`.
3. Em **Authentication → URL Configuration**: *Site URL* com o endereço do site e, em *Redirect URLs*, o endereço seguido de `**` (e `http://localhost:5173/**` para desenvolvimento).
4. E-mails sem SMTP próprio: o envio padrão do Supabase só entrega para e-mails da equipe do projeto e tem limite baixo por hora. Para cadastro funcionar para qualquer pessoa sem SMTP, desligue **Authentication → Sign In / Providers → Email → Confirm email**. Recuperação de senha por e-mail para todos exige um SMTP (há opções grátis, como Brevo ou Resend).

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gera dist/
```

## Testes

```bash
npm test                     # unitários (cálculos, agregação, mapeamento, erros)
npx playwright test          # ponta a ponta contra o Supabase configurado no .env
```

Os testes E2E usam três contas **de teste** já confirmadas, informadas em `.env.test` (veja `.env.test.example`). A conta C recebe ~30 anos de noites para testar os gráficos. Rodam em Chromium emulando desktop, notebook, iPad, Android e iPhone.

## Publicar no GitHub Pages

O workflow `.github/workflows/deploy.yml` testa, gera o build e publica a cada push na `main`.

Única configuração (uma vez): **Settings → Pages → Build and deployment → Source:** *GitHub Actions*. Não precisa criar variáveis.

## Créditos

Desenvolvido por **Pablo Gonçalves Santos** + Claude e outras inteligências artificiais.
