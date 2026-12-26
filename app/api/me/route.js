import { currentUser, json, unauthorized } from '../../../lib/auth'

export async function GET(req) {
  try {
    const user = await currentUser(req)
    if (!user) return unauthorized()
    return json({ user })
  } catch {
    return json({ error: 'خواندن حساب انجام نشد' }, 500)
  }
}
