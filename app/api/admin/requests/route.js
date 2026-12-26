import { currentUser, forbidden, json, unauthorized } from '../../../../lib/auth'
import { dispatchRequest, refundCredit } from '../../../../lib/dispatch'
import { sql } from '../../../../lib/db'

export async function GET(req) {
  try {
    return await listPending(req)
  } catch {
    return json({ error: 'خواندن درخواست‌ها انجام نشد' }, 500)
  }
}

async function listPending(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()
  if (user.role !== 'superadmin') return forbidden()

  const rows = await sql(
    `select send_requests.id, send_requests.message, send_requests.sender,
            send_requests.recipient_count, send_requests.parts, send_requests.cost,
            send_requests.status, send_requests.error, send_requests.created_at,
            users.username
     from send_requests
     join users on users.id = send_requests.user_id
     where send_requests.status in ('pending', 'sending')
     order by send_requests.id asc
     limit 50`
  )

  return json({
    requests: rows.map((row) => ({
      id: row.id,
      username: row.username,
      message: row.message,
      sender: row.sender,
      recipientCount: Number(row.recipient_count),
      parts: Number(row.parts),
      cost: Number(row.cost),
      status: row.status,
      error: row.error || '',
      createdAt: row.created_at
    }))
  })
}

export async function POST(req) {
  try {
    return await reviewPending(req)
  } catch {
    return json({ error: 'بررسی درخواست انجام نشد' }, 500)
  }
}

async function reviewPending(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()
  if (user.role !== 'superadmin') return forbidden()

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  const id = Number(body.id)
  const action = String(body.action || '')
  if (!Number.isInteger(id) || id < 1 || (action !== 'approve' && action !== 'reject')) {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  if (action === 'reject') {
    const claimed = await sql(
      `update send_requests
       set status = 'rejected', reviewed_at = now(), reviewed_by = $2
       where id = $1 and status = 'pending'
       returning id, user_id, cost`,
      [id, user.id]
    )
    if (!claimed[0]) return json({ error: 'این درخواست دیگر در انتظار تایید نیست' }, 409)
    await refundCredit(claimed[0].user_id, Number(claimed[0].cost))
    return json({ ok: true, status: 'rejected' })
  }

  const claimed = await sql(
    `update send_requests
     set status = 'sending', reviewed_at = now(), reviewed_by = $2
     where id = $1 and status = 'pending'
     returning id, user_id, message, sender, receptors, parts, cost`,
    [id, user.id]
  )
  if (!claimed[0]) return json({ error: 'این درخواست دیگر در انتظار تایید نیست' }, 409)

  const result = await dispatchRequest(claimed[0])
  if (result.retry) {
    await sql(
      `update send_requests
       set status = 'pending', reviewed_at = null, reviewed_by = null, error = $2
       where id = $1`,
      [id, result.error]
    )
    return json({ error: result.error }, 503)
  }

  const refund = Math.max(0, Number(claimed[0].cost) - result.spent)
  if (refund > 0) await refundCredit(claimed[0].user_id, refund)

  await sql(
    `update send_requests
     set status = $2, error = $3, entries = $4
     where id = $1`,
    [id, result.ok ? 'sent' : 'failed', result.error || null, JSON.stringify(result.entries)]
  )

  if (!result.ok) {
    return json({ error: result.error, status: 'failed', entries: result.entries }, 400)
  }

  return json({ ok: true, status: 'sent', entries: result.entries })
}
