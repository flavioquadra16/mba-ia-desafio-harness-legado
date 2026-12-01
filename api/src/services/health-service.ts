import { pingDatabase } from '../repositories/prisma'

export function databaseIsUp() {
  return pingDatabase()
}
