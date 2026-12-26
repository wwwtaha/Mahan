import { currentUser, forbidden, json, unauthorized } from '../../../../lib/auth'
import { sql } from '../../../../lib/db'

export async function GET(req) {
  try {
    const user = await currentUser(req)
    if (!user) return unauthorized()
    if (user.role !== 'superadmin') return forbidden()

    const rows = await sql(
      `select id, username, role, credit
       from users
       order by id asc`
    )

    return json({
      users: rows.map((row) => ({
        id: row.id,
        username: row.username,
        role: row.role,
        credit: Number(row.credit || 0)
      }))
    })
  } catch {
    return json({ error: 'خواندن کاربران انجام نشد' }, 500)
  }
}
