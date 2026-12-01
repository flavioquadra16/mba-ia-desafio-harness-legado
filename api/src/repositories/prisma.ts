import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()

export async function pingDatabase() {
  try {
    await prisma.$queryRaw`SELECT 1`
    return true
  } catch (err) {
    console.log('health: banco fora', err)
    return false
  }
}
