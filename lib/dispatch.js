import { sql } from './db.js'
import { callKavenegar, hasApiKey } from './kavenegar.js'

export async function dispatchRequest(request) {
  if (!hasApiKey()) {
    return { ok: false, retry: true, error: 'کلید کاوه‌نگار در دسترس نیست', entries: [], spent: 0 }
  }

  const phones = JSON.parse(request.receptors)
  const chunks = []
  for (let i = 0; i < phones.length; i += 200) {
    chunks.push(phones.slice(i, i + 200))
  }

  const entries = []
  try {
    for (const chunk of chunks) {
      const result = await callKavenegar('sms/send.json', {
        receptor: chunk.join(','),
        message: request.message,
        sender: request.sender
      })

      const status = result.data?.return?.status
      if (status !== 200) {
        return {
          ok: false,
          retry: false,
          error: result.data?.return?.message || 'ارسال انجام نشد',
          entries,
          spent: request.parts * entries.length
        }
      }

      entries.push(...(result.data.entries || []))
    }

    return {
      ok: true,
      retry: false,
      error: '',
      entries,
      spent: request.parts * entries.length
    }
  } catch {
    return {
      ok: false,
      retry: false,
      error: 'ارتباط با کاوه‌نگار برقرار نشد',
      entries,
      spent: request.parts * entries.length
    }
  }
}

export async function refundCredit(userId, amount) {
  if (amount <= 0) {
    const rows = await sql('select credit from users where id = $1', [userId])
    return Number(rows[0]?.credit || 0)
  }

  const rows = await sql(
    `update users
     set credit = credit + $1
     where id = $2
     returning credit`,
    [amount, userId]
  )
  return Number(rows[0]?.credit || 0)
}
