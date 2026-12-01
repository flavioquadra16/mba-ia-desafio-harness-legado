import { Router } from 'express'
import { databaseIsUp } from '../../services/health-service'

const router = Router()

router.get('/', async (_req, res) => {
  const up = await databaseIsUp()
  if (!up) {
    res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    return
  }
  res.json({ status: 'ok', db: 'ok' })
})

export default router
