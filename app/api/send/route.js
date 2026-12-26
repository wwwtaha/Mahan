import { currentUser, json, unauthorized } from '../../../lib/auth'
import { refundCredit } from '../../../lib/dispatch'
import { sql } from '../../../lib/db'
import { isMobile, normalizePhone, smsParts, toEnglishDigits } from '../../../lib/phones'

export async function POST(req) {
  try {
    return await submitSend(req)
  } catch {
    return json({ error: 'ثبت درخواست انجام نشد' }, 500)
  }
}

async function submitSend(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  const recent = await sql(
    `select count(*)::int as count
     from send_requests
     where user_id = $1 and created_at > now() - interval '10 minutes'`,
    [user.id]
  )
  if (Number(recent[0]?.count || 0) >= 8) {
    return json({ error: 'تعداد درخواست‌ها زیاد شده. کمی بعد دوباره امتحان کنید.' }, 429)
  }

  const pending = await sql(
    `select count(*)::int as count
     from send_requests
     where user_id = $1 and status = 'pending'`,
    [user.id]
  )
  if (Number(pending[0]?.count || 0) >= 5) {
    return json({ error: 'چند درخواست هنوز منتظر تایید است' }, 429)
  }

  let body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'درخواست نامعتبر است' }, 400)
  }

  const message = String(body.message || '').trim()
  const sender = toEnglishDigits(body.sender || '').replace(/\D/g, '')
  const receptors = Array.isArray(body.receptors) ? body.receptors : []

  if (!message) {
    return json({ error: 'متن پیام خالی است' }, 400)
  }

  if (message.length > 1800) {
    return json({ error: 'متن پیام از حد مجاز بلندتر است' }, 400)
  }

  if (sender && !/^\d{4,20}$/.test(sender)) {
    return json({ error: 'شماره خط فرستنده درست نیست' }, 400)
  }

  const phones = []
  const seen = new Set()
  for (const item of receptors) {
    const phone = normalizePhone(item)
    if (!isMobile(phone) || seen.has(phone)) continue
    seen.add(phone)
    phones.push(phone)
  }

  if (!phones.length) {
    return json({ error: 'حداقل یک شماره موبایل معتبر لازم است' }, 400)
  }

  if (phones.length > 1000) {
    return json({ error: 'در هر ارسال حداکثر ۱۰۰۰ شماره مجاز است' }, 400)
  }

  const parts = smsParts(message)
  const cost = parts.parts * phones.length

  const reserved = await sql(
    `update users
     set credit = credit - $1
     where id = $2 and credit >= $1
     returning credit`,
    [cost, user.id]
  )

  if (!reserved[0]) {
    const current = await sql('select credit from users where id = $1', [user.id])
    return json(
      { error: 'اعتبار شما برای این ارسال کافی نیست', credit: Number(current[0]?.credit || 0), cost },
      402
    )
  }

  try {
    const rows = await sql(
      `insert into send_requests
        (user_id, message, sender, receptors, recipient_count, parts, cost, status)
       values ($1, $2, $3, $4, $5, $6, $7, 'pending')
       returning id, status, cost, recipient_count, parts`,
      [user.id, message, sender, JSON.stringify(phones), phones.length, parts.parts, cost]
    )

    return json({
      request: rows[0],
      credit: Number(reserved[0].credit),
      cost
    })
  } catch {
    const credit = await refundCredit(user.id, cost)
    return json({ error: 'ثبت درخواست انجام نشد', credit }, 500)
  }
}
