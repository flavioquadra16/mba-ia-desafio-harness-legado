# Camadas

- `api/src/http`: Express, rotas, multer e status HTTP. Não importa `@prisma/client` nem `api/src/repositories`.
- `api/src/services`: regras de negócio. Não importa `express`, `multer` nem `api/src/http` (nem `import type`).
- `api/src/repositories`: Prisma. O HTTP recebe serviços já montados em `api/src/services/container.ts`.
- `api/src/config`: único lugar de `api/src` que lê `process.env`.
- `api/src/integrations`: único lugar que importa `openai`. O padrão é o classificador fake.
- `web/src/config`: único lugar do front que lê `import.meta.env`.
- O front não importa arquivos de `api/`. Tipos de chamado do front ficam em `web/src/domain/ticket.ts`.
- Erros de negócio são `HttpError` em `api/src/domain/http-error.ts`. As rotas traduzem para `{ error, message }`.
