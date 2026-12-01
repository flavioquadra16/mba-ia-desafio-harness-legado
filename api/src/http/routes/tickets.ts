import { Router } from 'express'
import multer from 'multer'
import { asyncHandler } from '../errors'
import { requireAuth } from '../middlewares/auth'
import { attachmentService, ticketService } from '../../services/container'

const router = Router()
const upload = multer({ storage: multer.memoryStorage() })

type TicketJsonSource = {
  id: string
  title: string
  description: string
  status: string
  category: string | null
  priority: string | null
  triageStatus: string
  customerId: string
  assigneeId: string | null
  createdAt: Date
  updatedAt: Date
}

type ReplyJsonSource = {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author: { id: string; name: string; role: string }
}

function toTicketJson(t: TicketJsonSource) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    category: t.category,
    priority: t.priority,
    triageStatus: t.triageStatus,
    customerId: t.customerId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

function toReplyJson(r: ReplyJsonSource) {
  return {
    id: r.id,
    ticketId: r.ticketId,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    author: r.author,
  }
}

function paramId(value: string | string[]) {
  return Array.isArray(value) ? value[0] : value
}

router.use(requireAuth)

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await ticketService.list(req.user, req.query)
    res.json({ ...result, items: result.items.map(toTicketJson) })
  }),
)

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const ticket = await ticketService.create(req.user, req.body)
    res.status(201).json(toTicketJson(ticket))
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const ticket = await ticketService.getDetails(req.user, paramId(req.params.id))
    if (!ticket) {
      res.status(404).json({ error: 'not_found', message: 'Chamado não encontrado' })
      return
    }
    res.json({
      ...toTicketJson(ticket),
      replies: ticket.replies.map(toReplyJson),
      attachments: ticket.attachments,
    })
  }),
)

router.post(
  '/:id/assign',
  asyncHandler(async (req, res) => {
    const ticket = await ticketService.assign(req.user, paramId(req.params.id))
    res.json(toTicketJson(ticket))
  }),
)

router.post(
  '/:id/resolve',
  asyncHandler(async (req, res) => {
    const ticket = await ticketService.resolve(req.user, paramId(req.params.id))
    res.json(toTicketJson(ticket))
  }),
)

router.post(
  '/:id/replies',
  asyncHandler(async (req, res) => {
    const reply = await ticketService.addReply(req.user, paramId(req.params.id), req.body)
    res.status(201).json(toReplyJson(reply))
  }),
)

router.post(
  '/:id/attachments',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const file = req.file
    const attachment = await attachmentService.upload(
      req.user,
      paramId(req.params.id),
      file
        ? { size: file.size, mimetype: file.mimetype, originalname: file.originalname, buffer: file.buffer }
        : undefined,
    )
    res.status(201).json(attachment)
  }),
)

router.post(
  '/:id/suggest-reply',
  asyncHandler(async (req, res) => {
    const result = await ticketService.suggestReply(req.user, paramId(req.params.id))
    res.json(result)
  }),
)

export default router
