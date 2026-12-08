# MyFinance API

API REST do **MyFinance** — *sua vida financeira organizada em um só lugar*.

> 🌐 **Aplicação:** https://myfinance-web-mocha.vercel.app · **API:** https://myfinance-api-one.vercel.app/api/health
>
> Frontend: [magnothe/My-finance](https://github.com/magnothe/My-finance)

**Stack:** Node.js 20+ · Express 5 · PostgreSQL · Sequelize · JWT · bcrypt · Zod

## Funcionalidades

| Módulo | Status |
| --- | --- |
| Autenticação (cadastro, login, JWT, recuperação de senha) | ✅ |
| Perfil, troca de senha, exclusão de conta (LGPD) | ✅ |
| Contas financeiras com saldo calculado | ✅ |
| Categorias padrão + personalizadas | ✅ |
| Receitas e despesas (pagar / receber / cancelar com estorno) | ✅ |
| Movimentações financeiras | ✅ |
| Dashboard (indicadores e 4 gráficos) | ✅ |
| Relatórios (receitas, despesas, fluxo de caixa, metas) + CSV | ✅ |
| Transferências entre contas | ✅ |
| Metas financeiras (aportes e retiradas) | ✅ |
| Orçamento mensal com alertas de 80% / estouro | ✅ |
| Painel administrativo | ✅ |
| Despesas recorrentes (geração automática sem duplicar) | ✅ |
| Cartões de crédito, faturas e compras parceladas | ✅ |
| Recuperação de senha por e-mail (SMTP) | ✅ |

## Como rodar localmente

Pré-requisitos: Node.js 20+ e um PostgreSQL acessível (local ou um banco gratuito no [Neon](https://neon.tech)).

> Documentação do banco (diagrama ER, tabelas e garantias): [docs/DATABASE.md](docs/DATABASE.md) · DDL completo: [docs/schema.sql](docs/schema.sql)

```bash
npm install
cp .env.example .env          # ajuste DATABASE_URL e JWT_SECRET
npm run db:migrate            # cria as tabelas
npm run db:seed               # categorias padrão, admin e usuário demo
npm run dev                   # http://localhost:3333
```

Usuários criados pelo seeder:

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Admin | `admin@myfinance.com` (ou `ADMIN_EMAIL`) | `Admin@12345` (ou `ADMIN_PASSWORD`) |
| Demo | `demo@myfinance.com` | `Demo@12345` (desative com `SEED_DEMO=false`) |

### Scripts

| Script | Descrição |
| --- | --- |
| `npm run dev` | Servidor com reload (nodemon) |
| `npm start` | Servidor em produção |
| `npm run db:migrate` / `db:migrate:undo` | Aplica / desfaz migrations |
| `npm run db:seed` | Executa os seeders |
| `npm run db:reset` | Recria o banco do zero |
| `npm test` | Testes unitários e de rotas |
| `RUN_INTEGRATION=true npm test` | Inclui testes de integração (precisa de banco com migrations) |

## Arquitetura

```
src/
├── config/        # env e configuração do Sequelize
├── controllers/   # recebem a requisição e devolvem a resposta
├── services/      # regras de negócio (todas aqui)
├── models/        # entidades Sequelize
├── migrations/    # versionamento do banco
├── seeders/       # dados iniciais
├── routes/        # definição dos endpoints
├── validators/    # schemas Zod de entrada
├── middlewares/   # auth, validação, rate limit, erros
├── utils/         # dinheiro em centavos, datas, CSV
├── app.js
└── server.js
```

### Decisões importantes

- **Lançamento ≠ movimentação.** `transactions` guarda receitas/despesas (previstas ou efetivadas). `financial_movements` guarda apenas o que **realmente** entrou/saiu de uma conta. O saldo é `saldo inicial + entradas − saídas` de movimentações — pendentes nunca afetam o saldo.
- **Sem dupla contagem (RN039).** Índice único `(transaction_id, kind)` garante no banco que um lançamento tem no máximo um movimento de origem e um estorno. O pagamento usa `SELECT ... FOR UPDATE`, então duas requisições simultâneas não pagam a mesma despesa.
- **Cancelamento com estorno.** Cancelar um lançamento efetivado cria um movimento `reversal` em vez de apagar o histórico.
- **Transferências** geram duas movimentações (saída + entrada) na mesma transação do banco e não são lançamentos, por isso nunca aparecem como receita/despesa.
- **Dinheiro em centavos.** O banco usa `DECIMAL(14,2)`; no JavaScript todo cálculo é feito em inteiros (centavos) — ver `src/utils/money.js`.
- **Transações Sequelize** em toda operação que altera mais de um registro.
- **Constraints no banco**: `CHECK amount > 0`, status válidos por tipo, data de pagamento obrigatória quando efetivado, contas de origem/destino distintas, e-mail único case-insensitive.
- **Cartões sem dupla contagem.** A compra é a despesa (por parcela, no mês da fatura); o pagamento da fatura é só saída de caixa. A VIEW `expense_entries` unifica lançamentos e parcelas para dashboard, orçamento e relatórios.
- **Recorrências** são materializadas como despesas pendentes até 30 dias à frente, pelo job (a cada 6h no servidor, diário pelo Vercel Cron) e sob demanda — o índice único impede duplicar um período.
- **Status "vencida"** é calculado (despesa pendente com vencimento passado), não gravado — não fica desatualizado.

## Endpoints

Todas as rotas usam o prefixo `/api`. Exceto as de autenticação pública, todas exigem `Authorization: Bearer <token>`.

<details>
<summary>Ver lista completa</summary>

**Auth** — `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`

**Usuário** — `GET|PUT /users/profile`, `PUT /users/password`, `DELETE /users/account` (body: `{ password }`)

**Dashboard** (`?month=&year=&months=`) — `GET /dashboard/summary`, `/cash-flow`, `/expenses-by-category`, `/monthly-comparison`, `/recent-transactions`, `/upcoming`, `/overview`

**Contas** — `GET|POST /accounts`, `GET|PUT|DELETE /accounts/:id`, `GET /accounts/:id/balance`, `GET /accounts/:id/movements`

**Categorias** — `GET|POST /categories`, `PUT|DELETE /categories/:id`

**Lançamentos** — `GET|POST /transactions`, `GET|PUT|DELETE /transactions/:id`, `PATCH /transactions/:id/pay`, `PATCH /transactions/:id/receive`
Filtros: `type, status (pending|paid|received|cancelled|overdue), category_id, account_id, start_date, end_date, date_field, search, sort, page, limit`

**Transferências** — `GET|POST /transfers`, `GET /transfers/:id`, `DELETE /transfers/:id` (cancela com estorno)

**Metas** — `GET|POST /goals`, `GET|PUT|DELETE /goals/:id`, `POST /goals/:id/contributions`, `GET /goals/:id/history`

**Orçamentos** — `GET|POST /budgets`, `GET|PUT|DELETE /budgets/:id`, `GET /budgets/:id/progress`

**Recorrências** — `GET|POST /recurrences`, `GET|PUT|DELETE /recurrences/:id` (DELETE encerra), `PATCH /recurrences/:id/pause`, `PATCH /recurrences/:id/resume`
O `PUT` aceita `apply_to: "future" | "future_and_pending"` (RN044).

**Cartões e faturas** — `GET|POST /credit-cards`, `GET|PUT|DELETE /credit-cards/:id`, `GET /credit-cards/:id/invoices`, `GET /invoices`, `GET /invoices/:id`, `PATCH /invoices/:id/pay`

**Compras parceladas** — `GET|POST /purchases`, `GET /purchases/:id`, `GET /purchases/:id/installments`, `DELETE /purchases/:id` (cancela)

**Relatórios** — `GET /reports/income`, `/expenses`, `/cash-flow`, `/credit-cards`, `/goals`, `/export/csv?type=income|expense|all`
Filtros combináveis: `start_date, end_date, category_id, account_id, status`

**Admin** (perfil `admin`) — `GET /admin/stats`, `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/status`, `GET|POST /admin/categories`, `PUT|DELETE /admin/categories/:id`

</details>

Erros seguem o formato `{ "error": "mensagem", "details": [{ "field": "...", "message": "..." }] }`.

## Deploy (Vercel + Neon)

A API roda na Vercel como função serverless (`api/index.js` exporta o app Express; `vercel.json` redireciona tudo para ela e agenda o cron das recorrências). O banco é PostgreSQL no Neon.

1. Crie o banco no Neon e copie a string de conexão **com pooling**.
2. Rode as migrations a partir da sua máquina com a string no `.env`: `npm run db:migrate && npm run db:seed`.
3. Importe este repositório na Vercel e configure as variáveis:

| Variável | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | string do Neon (pooler, `sslmode=verify-full`) |
| `DB_SSL` | `true` |
| `JWT_SECRET` | texto longo e aleatório |
| `CORS_ORIGIN` / `FRONTEND_URL` | URL do frontend |
| `CRON_SECRET` | texto aleatório (a Vercel envia no cron) |
| `SMTP_*`, `MAIL_FROM` | opcional — e-mail de recuperação de senha |

> Recuperação de senha: com `SMTP_HOST/SMTP_USER/SMTP_PASS` configurados o link vai por e-mail. Sem SMTP, em desenvolvimento o link aparece na tela e no log; em produção ele não é exposto.

Também funciona em Render/Railway: `npm start` sobe o servidor tradicional (com o job de recorrências a cada 6h).
