# PISO

PISO is a personal finance app for people managing their money in Philippine pesos. Track income and expenses across wallets, transfer money between them and plan around paydays. Moving money from one wallet to another records a transfer so it does not count as new income.

The app uses Next.js, PostgreSQL, Prisma and Supabase authentication. Amounts are stored as whole centavos to keep balances exact. Expense category suggestions come from the user's own transaction history and require their approval.

## Explore the demo

With the app running locally, open `/preview` to explore synthetic records. Visit `/preview/category-suggestions` to try categorizing an expense. The demo is suitable for exploring the interface. Production use still requires live database, authentication and deployment checks.
