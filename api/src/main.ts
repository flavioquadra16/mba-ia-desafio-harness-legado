import { app } from './http/app'
import { env } from './config/env'
import { log } from './utils/log'

app.listen(env.port, () => {
  log(`API rodando em http://localhost:${env.port}`)
})
