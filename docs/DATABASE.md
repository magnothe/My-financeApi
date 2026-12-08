# Banco de dados — MyFinance (PostgreSQL)

- **Produção:** Neon (PostgreSQL 18), região São Paulo (`sa-east-1`), via pooler.
- **Fonte da verdade:** as migrations em [`src/migrations`](../src/migrations). O DDL completo gerado a partir delas está em [`schema.sql`](schema.sql) (`npm run db:schema`).
- Valores monetários em `DECIMAL(14,2)`; no JavaScript todo cálculo é feito em centavos inteiros.

## Diagrama entidade-relacionamento

```mermaid
erDiagram
    users ||--o{ accounts : possui
    users ||--o{ categories : "cria (personalizadas)"
    users ||--o{ transactions : lança
    users ||--o{ transfers : faz
    users ||--o{ credit_cards : possui
    users ||--o{ purchases : faz
    users ||--o{ recurring_expenses : agenda
    users ||--o{ financial_goals : define
    users ||--o{ budgets : planeja
    users ||--o{ password_resets : solicita

    accounts ||--o{ transactions : "conta do lançamento"
    accounts ||--o{ financial_movements : "altera saldo"
    accounts ||--o{ credit_cards : "paga a fatura"
    categories ||--o{ transactions : classifica
    categories ||--o{ purchases : classifica
    categories ||--o{ budget_categories : limita

    transactions ||--o{ financial_movements : "origem + estorno"
    transfers ||--|{ financial_movements : "saída + entrada"
    invoices ||--o{ financial_movements : "pagamento"
    recurring_expenses ||--o{ transactions : gera

    credit_cards ||--o{ invoices : fatura
    credit_cards ||--o{ purchases : registra
    purchases ||--|{ installments : "dividida em"
    invoices ||--o{ installments : agrupa

    financial_goals ||--o{ goal_contributions : "aportes/retiradas"
    budgets ||--|{ budget_categories : contém
```

## Tabelas

| Tabela | Papel |
| --- | --- |
| `users` | Usuários (`role` user/admin, `status` ativo/inativo). E-mail único sem diferenciar maiúsculas. |
| `password_resets` | Tokens de recuperação (apenas o hash SHA-256), com expiração e uso único. |
| `accounts` | Contas financeiras com saldo inicial. O saldo atual é calculado. |
| `categories` | Categorias de receita/despesa; `user_id NULL` = padrão do sistema. |
| `transactions` | Receitas e despesas (previstas ou efetivadas). `recurrence_id` liga à recorrência que gerou. |
| `financial_movements` | **Somente** o que realmente entrou/saiu de uma conta: lançamento efetivado, transferência ou pagamento de fatura. Estornos são novas linhas (`kind = reversal`). |
| `transfers` | Transferências entre contas próprias (geram 2 movimentações, nunca receita/despesa). |
| `recurring_expenses` | Configuração de despesas recorrentes (frequência, dia de vencimento, próxima ocorrência). |
| `credit_cards` | Cartões com limite, dia de fechamento e de vencimento. |
| `invoices` | Faturas mensais por cartão (uma por mês de referência). |
| `purchases` | Compras no cartão (à vista ou parceladas), com categoria. |
| `installments` | Parcelas de cada compra, cada uma em uma fatura. |
| `financial_goals` / `goal_contributions` | Metas e seu histórico de aportes/retiradas. |
| `budgets` / `budget_categories` | Orçamento mensal e limite por categoria. |

### VIEW `expense_entries`

Une despesas de `transactions` e parcelas de cartão (`installments`) em um só formato. Dashboard, orçamentos e relatórios leem desta view:

- a **compra** no cartão é a despesa (com categoria), contabilizada pela parcela no mês da fatura;
- o **pagamento da fatura** é apenas uma saída de caixa (`financial_movements`), nunca uma segunda despesa (RN051).

## Garantias no próprio banco

| Regra | Como o banco garante |
| --- | --- |
| Lançamento nunca conta duas vezes no saldo (RN039) | `UNIQUE (transaction_id, kind)` em `financial_movements` |
| Fatura paga uma única vez (RN050) | `UNIQUE (invoice_id, kind)` em `financial_movements` |
| Recorrência não duplica período (RN041) | `UNIQUE (recurrence_id, competence_date)` em `transactions` |
| Uma fatura por cartão/mês (RN047) | `UNIQUE (credit_card_id, reference_year, reference_month)` |
| Um orçamento por mês (RN069) | `UNIQUE (user_id, year, month)` |
| Valores positivos (RN024, RN032, RN045, RN052, RN059, RN063) | `CHECK (amount > 0)` etc. |
| Origem ≠ destino (RN058) | `CHECK (source_account_id <> destination_account_id)` |
| Efetivado tem data de pagamento (RN036) | `CHECK (status NOT IN ('paid','received') OR payment_date IS NOT NULL)` |
| Dias de cartão válidos (RN046) | `CHECK (closing_day BETWEEN 1 AND 31)` |
| Movimento tem uma única origem | `CHECK` somando `transaction_id`, `transfer_id`, `invoice_id` ≤ 1 |
| Exclusão de conta do usuário (LGPD) | `ON DELETE CASCADE` a partir de `users` |

Operações com mais de um registro usam transações (`sequelize.transaction`) com `SELECT ... FOR UPDATE` quando há risco de concorrência (pagar, receber, pagar fatura, transferir, cancelar).

## Comandos

```bash
npm run db:migrate         # cria/atualiza as tabelas
npm run db:seed            # categorias padrão, admin e usuário demo
npm run db:migrate:undo    # desfaz tudo
npm run db:schema          # regenera docs/schema.sql (precisa de SCHEMA_DATABASE_URL de um banco vazio)
```
