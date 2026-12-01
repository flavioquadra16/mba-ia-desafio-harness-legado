# Balcão

Central de chamados. Clientes abrem chamados, um worker classifica categoria e prioridade, atendentes respondem e o admin acompanha os números. A API continua com o mesmo contrato HTTP de antes.

## Como rodar

Pré-requisitos: Node.js 22 ou superior, Docker com `docker compose`, Git e Bash. No Windows, use o Git Bash ou o WSL.

Na raiz de um clone limpo:

```bash
bash scripts/up.sh
```

O comando instala dependências, sobe um Postgres só desta cópia, aplica migrations, carrega a seed, inicia API, worker e front, ativa o hook de commit e imprime quatro dados:

- `API`: endereço da API desta cópia
- `Front`: endereço do front, já apontando para essa API
- `Banco`: URL do Postgres desta cópia
- `Anexos`: pasta onde os uploads desta cópia são gravados

Rodar `bash scripts/up.sh` de novo, sem derrubar, termina sem erro e não duplica as contas nem os chamados da seed.

Para encerrar só o que esta cópia subiu (a outra worktree continua no ar):

```bash
bash scripts/down.sh
```

Gates, sem parar na primeira falha:

```bash
bash scripts/gates.sh
```

A IA sobe em modo fake. Não é preciso chave.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`bash scripts/gates.sh` executa todas as verificações e termina com uma linha por violação, no formato `G4 api/src/http/routes/stats.ts`. Dependência sem uso inclui o nome: `G10 api/package.json left-pad`. O código de saída é diferente de zero se qualquer regra falhar.

| Regra | O que barra | Ferramenta |
|---|---|---|
| G1 | Erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | Erro ou warning de lint, inclusive variável ou import sem uso e `any` explícito | ESLint (`@typescript-eslint/no-unused-vars`, `no-explicit-any`) |
| G3 | Teste unitário da API falhando (`api/src/**/*.test.ts`) | Vitest |
| G4 | `api/src/http` importando `@prisma/client` ou `api/src/repositories` | `scripts/gates.mjs` |
| G5 | `process.env` fora de `api/src/config` ou `import.meta.env` fora de `web/src/config` | `scripts/gates.mjs` |
| G6 | `api/src/services` importando `express`, `multer` ou `api/src/http`, inclusive `import type` | `scripts/gates.mjs` |
| G7 | `openai` importado fora de `api/src/integrations` | `scripts/gates.mjs` |
| G8 | `web/` importando arquivo de `api/`, inclusive `import type` | `scripts/gates.mjs` |
| G9 | Import circular em `api/src` ou `web/src` | `scripts/gates.mjs` |
| G10 | Arquivo sem uso, export sem uso (inclusive tipo) ou dependência sem uso | Knip |
| G11 | `console.log` em `api/src/http` ou `api/src/services` | `scripts/gates.mjs` |
| G12 | URL fixa `http://localhost:4000` ou `http://localhost:5173` em `api/src` ou `web/src`, fora de `config` | `scripts/gates.mjs` |

G11 existe porque o guia antigo mandava depurar com `console.log` e deixar o rastro nas rotas e nos serviços. G12 existe porque endereço fixo impede duas worktrees ao mesmo tempo; o padrão mora só na configuração.

Para ver uma regra própria falhar:

```bash
bash scripts/aplicar-violacao.sh G11
bash scripts/gates.sh
bash scripts/desfazer-violacao.sh G11
```

Troque `G11` por `G12` para a URL fixa. Os exemplos versionados estão em `docs/violacoes/G11` e `docs/violacoes/G12`, fora de `api/src` e `web/src`, e só entram no código quando o comando acima copia o arquivo.

O hook `scripts/githooks/pre-commit` roda tipo (`tsc`) e lint (`eslint`) antes de cada commit. `bash scripts/up.sh` define `core.hooksPath` para `scripts/githooks`.

O kit do repositório confere G1 a G10:

```bash
bash kit-gates/verificar.sh . "bash scripts/gates.sh"
```

## Decisões

Cada worktree chama `docker compose -p balcao<hash>` com uma porta de Postgres livre. API, worker e Vite também recebem portas livres, gravadas em `.balcao/instance.env` junto com os PIDs. A pasta de anexos é `.balcao/uploads` daquela cópia. O front lê `web/.env.local` (`VITE_API_URL`) e a API libera CORS só para o `WEB_ORIGIN` dessa cópia. Derrubar uma cópia não mexe no compose nem nos processos da outra.

As violações que já existiam foram corrigidas no código: rotas passaram a chamar serviços (`api/src/services/container.ts`), `HttpError` saiu de `http` para `api/src/domain/http-error.ts`, leitura de ambiente ficou em `api/src/config/env.ts` e `web/src/config/env.ts`, o front deixou de importar `api/src/domain/ticket.ts`, o ciclo entre serviço de chamado e notificação foi quebrado em `api/src/utils/ticket-ref.ts`, e dependências sem uso (`lodash`, `axios`) foram removidas. Não há `eslint-disable` nem `@ts-ignore` em `api/src` ou `web/src`.

O `CLAUDE.md` antigo descrevia pastas, comandos e portas que não existem. Ele agora só aponta para `AGENTS.md`, que fica com no máximo 60 linhas. O detalhe das camadas está em `docs/camadas.md`.

Registro do que os agentes erraram e do que o harness passou a impedir: [docs/incidentes.md](docs/incidentes.md).
