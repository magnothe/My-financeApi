# MyFinance API

API REST do **MyFinance** — *sua vida financeira organizada em um só lugar*.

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
| Despesas recorrentes, cartões, faturas, parcelamentos | 🔜 próxima etapa |

## Como rodar localmente

Pré-requisitos: Node.js 20+ e um PostgreSQL acessível.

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

**Relatórios** — `GET /reports/income`, `/expenses`, `/cash-flow`, `/goals`, `/export/csv?type=income|expense|all`
Filtros combináveis: `start_date, end_date, category_id, account_id, status`

**Admin** (perfil `admin`) — `GET /admin/stats`, `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/status`, `GET|POST /admin/categories`, `PUT|DELETE /admin/categories/:id`

</details>

Erros seguem o formato `{ "error": "mensagem", "details": [{ "field": "...", "message": "..." }] }`.

## Deploy (ex.: Render + Neon/Supabase)

1. Crie um banco PostgreSQL e copie a connection string.
2. Crie um *Web Service* apontando para este repositório.
   - Build: `npm install`
   - Start: `npm run db:migrate && npm run db:seed && npm start`
3. Variáveis: `NODE_ENV=production`, `DATABASE_URL`, `DB_SSL=true`, `JWT_SECRET` (longa e aleatória), `CORS_ORIGIN` e `FRONTEND_URL` (URL do frontend), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SEED_DEMO`.

> Recuperação de senha: sem serviço de e-mail configurado, o link aparece no log do servidor (e na resposta, fora de produção). Integrar SMTP/Resend está nos próximos passos.
