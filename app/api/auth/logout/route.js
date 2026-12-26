import { clearSessionCookie, destroySession, json } from '../../../../lib/auth'

export async function POST(req) {
  await destroySession(req)
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
}
