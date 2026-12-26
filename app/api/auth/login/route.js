import {
  createSession,
  json,
  normalizeUsername,
  publicUser,
  sessionCookie,
  verifyPassword
} from '../../../../lib/auth'
import { sql } from '../../../../lib/db'
import { tooManyAttempts } from '../../../../lib/limit'

export async function POST(req) {

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  const username = normalizeUsername(body.username)
  const password = String(body.password || '')

  try {
    const rows = await sql('select id, username, role, credit, password_hash from users where username = $1', [username])
    const row = rows[0]
    const ok = row ? await verifyPassword(password, row.password_hash) : false

    if (!ok) {
      if (await tooManyAttempts(`login:${username || 'unknown'}`, 8, 15)) {
        return json({ error: 'تعداد درخواست‌ها زیاد شده. کمی بعد دوباره امتحان کنید.' }, 429)
      }
      return json({ error: 'نام کاربری یا رمز درست نیست' }, 401)
    }

    const token = await createSession(row.id)
    return json({ user: publicUser(row) }, 200, { 'set-cookie': sessionCookie(token, 30 * 24 * 60 * 60) })
  } catch {
    return json({ error: 'ورود انجام نشد. کمی بعد دوباره امتحان کنید.' }, 500)
  }
}
