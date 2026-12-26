import { currentUser, forbidden, json, normalizeUsername, unauthorized } from '../../../../lib/auth'
import { sql } from '../../../../lib/db'
import { toEnglishDigits } from '../../../../lib/phones'

export async function POST(req) {
  try {
    return await grantCredit(req)
  } catch {
    return json({ error: 'دادن اعتبار انجام نشد' }, 500)
  }
}

async function grantCredit(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()
  if (user.role !== 'superadmin') return forbidden()

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  const username = normalizeUsername(body.username)
  const amount = Number(toEnglishDigits(body.amount))

  if (!username) {
    return json({ error: 'نام کاربری لازم است' }, 400)
  }

  if (!Number.isInteger(amount) || amount < 1 || amount > 1000000) {
    return json({ error: 'مقدار اعتبار باید عددی بین ۱ تا ۱٬۰۰۰٬۰۰۰ باشد' }, 400)
  }

  const rows = await sql(
    `update users
     set credit = credit + $1
     where username = $2
     returning id, username, role, credit`,
    [amount, username]
  )

  if (!rows[0]) {
    return json({ error: 'این کاربر پیدا نشد' }, 404)
  }

  return json({
    user: {
      id: rows[0].id,
      username: rows[0].username,
      role: rows[0].role,
      credit: Number(rows[0].credit || 0)
    }
  })
}
