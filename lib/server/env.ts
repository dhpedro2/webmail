import 'server-only'
import { loadEnvConfig } from '@next/env'

// Explicitly load the standard Next.js environment files for server routes and sessions.
loadEnvConfig(process.cwd(), process.env.NODE_ENV === 'development')

export function serverEnv(name: string) {
  return process.env[name]
}
