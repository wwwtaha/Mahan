import { createSession, hashPassword, json, normalizeUsername, publicUser, sessionCookie, validPassword, validUsername } from '../../../../lib/auth'
import { withTransaction } from '../../../../lib/db'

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

  if (!validUsername(username)) {
    return json({ error: 'نام کاربری باید ۳ تا ۳۲ حرف، عدد یا _ باشد' }, 400)
  }

  if (!validPassword(password)) {
    return json({ error: 'رمز باید حداقل ۶ نویسه باشد' }, 400)
  }

  const passwordHash = await hashPassword(password)

  try {
    const user = await withTransaction(async (query) => {
      await query('select pg_advisory_xact_lock($1)', [7272742])
      const existing = await query('select id from users limit 1')
      const role = existing.length ? 'user' : 'superadmin'
      const rows = await query(
        `insert into users (username, password_hash, role, credit)
         values ($1, $2, $3, 0)
         returning id, username, role, credit`,
        [username, passwordHash, role]
      )
      return publicUser(rows[0])
    })

    const token = await createSession(user.id)
    return json({ user }, 200, { 'set-cookie': sessionCookie(token, 30 * 24 * 60 * 60) })
  } catch (error) {
    if (error?.code === '23505' || String(error?.message || '').includes('unique')) {
      return json({ error: 'این نام کاربری گرفته شده' }, 409)
    }
    return json({ error: 'ساخت حساب انجام نشد' }, 500)
  }
}
