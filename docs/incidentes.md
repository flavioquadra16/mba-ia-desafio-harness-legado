# Incidentes

Erros reais de agente e a mudança no harness que impede a repetição.

## 1. Seed quebrava na segunda subida

A seed usava `create` para as três contas. A segunda execução de `scripts/up.sh` no mesmo banco falhava com unique constraint e o agente lia o CLAUDE.md antigo, que mandava apagar o volume. A seed passou a fazer upsert das contas e a criar chamado só quando o título ainda não existe para aquele cliente.

Commit: `8c30dd4`

## 2. A segunda cópia não tinha endereço próprio

Portas 4000, 5173 e 5432 e o CORS `http://localhost:5173` estavam fixos. A segunda worktree não subia, e o front dela falava com a API errada. `scripts/up.mjs` reserva portas livres, um Postgres por cópia (`docker compose -p`) e grava `WEB_ORIGIN` e `VITE_API_URL` daquela cópia. A segunda subida também não roda `prisma generate` se o client já existe: com a API no ar o binário fica travado e o generate quebrava a repetição. `scripts/down.mjs` só mata os processos e o compose dessa cópia.

Commit: `3b4e1ca`

## 3. O lint do gate não enxergava arquivo

O comando de gates pedia o formatador `unix` do ESLint. Nessa versão o formatador não vem no núcleo: o processo saía com erro genérico e a lista final não trazia o arquivo da variável sem uso. O gate passou a ler o relatório JSON do ESLint (`-f json --max-warnings 0`) e emitir `G2 <arquivo>`.

Commit: `0abd85c`
