import { ticketRepository } from '../repositories/ticket-repository'

export function getStats() {
  return ticketRepository.stats()
}
