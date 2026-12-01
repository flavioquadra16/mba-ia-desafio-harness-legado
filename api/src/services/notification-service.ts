import { formatTicketRef } from '../utils/ticket-ref'
import { log } from '../utils/log'

export function notifyAssignee(ticket: { id: string; title: string }, assigneeId: string) {
  log(`[notificacao] chamado ${formatTicketRef(ticket)} atribuido para ${assigneeId}`)
}
