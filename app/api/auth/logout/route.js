import { clearSessionCookie, destroySession, json } from '../../../../lib/auth'

export async function POST(req) {
  try {
    await destroySession(req)
  } catch {
  }
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
}
