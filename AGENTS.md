# AGENTS.md

Índice do Balcão. Detalhe de camadas: `docs/camadas.md`. Incidentes: `docs/incidentes.md`.

## Ambiente

Pré-requisitos: Node.js 22+, Docker, Git, Bash.

- Subir (clone limpo, repetível): `bash scripts/up.sh`
- Derrubar só esta cópia: `bash scripts/down.sh`
- Gates: `bash scripts/gates.sh`

A subida imprime a URL da API, a URL do front, a URL do banco e a pasta de anexos. Cada worktree escolhe portas, base Postgres e pasta de anexos próprios. A IA fica em `AI_MODE=fake`.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | admin@balcao.dev | Admin@123 |
| atendente | agente@balcao.dev | Agente@123 |
| cliente | cliente@balcao.dev | Cliente@123 |

## Camadas

`http` não importa Prisma nem `repositories`. `services` não importa Express, Multer nem `http`. `process.env` só em `api/src/config`. `import.meta.env` só em `web/src/config`. `openai` só em `api/src/integrations`. O front não importa `api/`.

## Gates e hook

`bash scripts/gates.sh` roda todas as regras e lista `G<id> <arquivo>`. O hook `scripts/githooks/pre-commit` roda tipo (tsc) e lint (eslint); `scripts/up.sh` aponta `core.hooksPath` para essa pasta.

Violações de exemplo: `bash scripts/aplicar-violacao.sh G11` ou `G12`, depois `bash scripts/desfazer-violacao.sh G11`.
