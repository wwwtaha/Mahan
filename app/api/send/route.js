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
  if (tooMany(clientIp(req))) {
    return Response.json({ error: 'تعداد ارسال‌ها زیاد شده. کمی بعد دوباره امتحان کنید.' }, { status: 429 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'درخواست نامعتبر است' }, { status: 400 })
  }

  const message = String(body.message || '').trim()
  const sender = toEnglishDigits(body.sender || '').replace(/\D/g, '')
  const receptors = Array.isArray(body.receptors) ? body.receptors : []

  if (!message) {
    return Response.json({ error: 'متن پیام خالی است' }, { status: 400 })
  }

  if (message.length > 1800) {
    return Response.json({ error: 'متن پیام از حد مجاز بلندتر است' }, { status: 400 })
  }

  if (sender && !/^\d{4,20}$/.test(sender)) {
    return Response.json({ error: 'شماره خط فرستنده درست نیست' }, { status: 400 })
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
    return Response.json({ error: 'حداقل یک شماره موبایل معتبر لازم است' }, { status: 400 })
  }

  if (phones.length > 1000) {
    return Response.json({ error: 'در هر ارسال حداکثر ۱۰۰۰ شماره مجاز است' }, { status: 400 })
  }

  const parts = smsParts(message)
  const chunks = []
  for (let i = 0; i < phones.length; i += 200) {
    chunks.push(phones.slice(i, i + 200))
  }

  if (!hasApiKey()) {
    const now = Math.floor(Date.now() / 1000)
    return Response.json({
      sample: true,
      parts: parts.parts,
      entries: phones.map((phone, index) => ({
        messageid: 900000 + index,
        receptor: phone,
        message,
        sender: sender || '1000',
        status: 1,
        statustext: 'نمونه — ارسال واقعی انجام نشد',
        date: now,
        cost: parts.parts * 120
      }))
    })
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
        return Response.json(
          { error: result.data?.return?.message || 'ارسال انجام نشد', entries },
          { status: 400 }
        )
      }

      entries.push(...(result.data.entries || []))
    }

    return Response.json({
      sample: false,
      parts: parts.parts,
      entries
    })
  } catch {
    return Response.json({ error: 'ارتباط با کاوه‌نگار برقرار نشد' }, { status: 502 })
  }
}
