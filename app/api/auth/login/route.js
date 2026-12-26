import {
  createSession,
  json,
  normalizeUsername,
  publicUser,
  sessionCookie,
  verifyPassword
} from '../../../../lib/auth'
import { sql } from '../../../../lib/db'

const hits = new Map()

function clientIp(req) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

function tooMany(ip) {
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((time) => now - time < 10 * 60 * 1000)
  if (list.length >= 12) {
    hits.set(ip, list)
    return true
  }
  list.push(now)
  hits.set(ip, list)
  return false
}

export async function POST(req) {
  if (tooMany(clientIp(req))) {
    return json({ error: 'تعداد درخواست‌ها زیاد شده. کمی بعد دوباره امتحان کنید.' }, 429)
  }

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  const username = normalizeUsername(body.username)
  const password = String(body.password || '')
  const rows = await sql('select id, username, role, credit, password_hash from users where username = $1', [username])
  const row = rows[0]
  const ok = row ? await verifyPassword(password, row.password_hash) : false

  if (!ok) {
    return json({ error: 'نام کاربری یا رمز درست نیست' }, 401)
  }

  const token = await createSession(row.id)
  return json({ user: publicUser(row) }, 200, { 'set-cookie': sessionCookie(token, 30 * 24 * 60 * 60) })
}
