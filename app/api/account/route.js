import { currentUser, forbidden, json, unauthorized } from '../../../lib/auth'
import { callKavenegar, hasApiKey } from '../../../lib/kavenegar'

export async function GET(req) {
  const user = await currentUser(req)
  if (!user) return unauthorized()
  if (user.role !== 'superadmin') return forbidden()

  if (!hasApiKey()) {
    return json({ error: 'کلید کاوه‌نگار در دسترس نیست' }, 503)
  }

  try {
    const result = await callKavenegar('account/info.json', {})
    const status = result.data?.return?.status
    if (status !== 200) {
      return json({ error: result.data?.return?.message || 'خواندن اعتبار انجام نشد' }, 400)
    }

    return json({
      remaincredit: result.data.entries.remaincredit
    })
  } catch {
    return json({ error: 'ارتباط با کاوه‌نگار برقرار نشد' }, 502)
  }
}
