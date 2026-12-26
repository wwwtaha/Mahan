import { currentUser, json, unauthorized } from '../../../lib/auth'
import { sql } from '../../../lib/db'

export async function GET(req) {
  try {
    const user = await currentUser(req)
    if (!user) return unauthorized()

    const rows = await sql(
      `select id, message, recipient_count, parts, cost, status, error, created_at
       from send_requests
       where user_id = $1
       order by id desc
       limit 20`,
      [user.id]
    )

    return json({
      requests: rows.map((row) => ({
        id: row.id,
        message: row.message,
        recipientCount: Number(row.recipient_count),
        parts: Number(row.parts),
        cost: Number(row.cost),
        status: row.status,
        error: row.error || '',
        createdAt: row.created_at
      }))
    })
  } catch {
    return json({ error: 'خواندن درخواست‌ها انجام نشد' }, 500)
  }
}
