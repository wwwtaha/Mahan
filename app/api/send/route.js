import { currentUser, json, unauthorized } from '../../../lib/auth'
import { sql } from '../../../lib/db'
import { callKavenegar, hasApiKey } from '../../../lib/kavenegar'
import { isMobile, normalizePhone, smsParts, toEnglishDigits } from '../../../lib/phones'

const hits = new Map()

function clientIp(req) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
}

function tooMany(ip) {
  const now = Date.now()
  const windowMs = 10 * 60 * 1000
  const list = (hits.get(ip) || []).filter((time) => now - time < windowMs)
  if (list.length >= 8) {
    hits.set(ip, list)
    return true
  }
  list.push(now)
  hits.set(ip, list)
  return false
}

export async function POST(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()

  if (tooMany(`${user.id}:${clientIp(req)}`)) {
    return json({ error: 'تعداد ارسال‌ها زیاد شده. کمی بعد دوباره امتحان کنید.' }, 429)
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

  if (user.credit < cost) {
    return json({ error: 'اعتبار شما برای این ارسال کافی نیست', credit: user.credit, cost }, 402)
  }

  if (!hasApiKey()) {
    return json({ error: 'کلید کاوه‌نگار در دسترس نیست' }, 503)
  }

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

  const chunks = []
  for (let i = 0; i < phones.length; i += 200) {
    chunks.push(phones.slice(i, i + 200))
  }

  try {
    const entries = []
    for (const chunk of chunks) {
      const result = await callKavenegar('sms/send.json', {
        receptor: chunk.join(','),
        message,
        sender
      })

      const status = result.data?.return?.status
      if (status !== 200) {
        const spent = parts.parts * entries.length
        const credit = await settleCredit(user.id, cost, spent)
        return json(
          { error: result.data?.return?.message || 'ارسال انجام نشد', entries, credit, cost: spent },
          400
        )
      }

      entries.push(...(result.data.entries || []))
    }

    const spent = parts.parts * entries.length
    const credit = await settleCredit(user.id, cost, spent)

    return json({
      parts: parts.parts,
      cost: spent,
      credit,
      entries
    })
  } catch {
    const credit = await settleCredit(user.id, cost, 0)
    return json({ error: 'ارتباط با کاوه‌نگار برقرار نشد', credit }, 502)
  }
}

async function settleCredit(userId, reserved, spent) {
  const refund = Math.max(0, reserved - spent)
  if (refund > 0) {
    const rows = await sql(
      `update users
       set credit = credit + $1
       where id = $2
       returning credit`,
      [refund, userId]
    )
    return Number(rows[0]?.credit || 0)
  }

  const current = await sql('select credit from users where id = $1', [userId])
  return Number(current[0]?.credit || 0)
}
