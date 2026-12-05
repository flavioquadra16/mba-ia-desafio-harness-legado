import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1).default('postgresql://balcao:balcao@localhost:5432/balcao'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  JWT_SECRET: z.string().min(1).default('dev-secret'),
  AI_MODE: z.enum(['fake', 'openai']).default('fake'),
  OPENAI_API_KEY: z.string().optional().default(''),
  UPLOAD_DIR: z.string().min(1).default('/tmp/balcao/uploads'),
  TRIAGE_INTERVAL_MS: z.coerce.number().default(2000),
  WEB_ORIGIN: z.string().min(1).default('http://localhost:5173'),
})

const parsed = schema.parse(process.env)

export const env = {
  databaseUrl: parsed.DATABASE_URL,
  nodeEnv: parsed.NODE_ENV,
  port: parsed.PORT,
  jwtSecret: parsed.JWT_SECRET,
  aiMode: parsed.AI_MODE,
  openaiApiKey: parsed.OPENAI_API_KEY,
  uploadDir: parsed.UPLOAD_DIR,
  triageIntervalMs: parsed.TRIAGE_INTERVAL_MS,
  webOrigin: parsed.WEB_ORIGIN,
}
