export function log(...parts: unknown[]) {
  const line = parts
    .map((part) => {
      if (typeof part === 'string') return part
      if (part instanceof Error) return part.stack || part.message
      try {
        return JSON.stringify(part)
      } catch {
        return String(part)
      }
    })
    .join(' ')
  process.stdout.write(`${line}\n`)
}
