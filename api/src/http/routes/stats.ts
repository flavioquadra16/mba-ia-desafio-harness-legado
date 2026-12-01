import { Router } from 'express'
import { requireAuth, requireRole } from '../middlewares/auth'
import { getStats } from '../../services/stats-service'

const router = Router()

router.get('/', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    res.json(await getStats())
  } catch (err) {
    next(err)
  }
})

export default router
