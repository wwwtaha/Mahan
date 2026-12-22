import { callKavenegar, hasApiKey } from '../../../lib/kavenegar'

export async function GET() {
  if (!hasApiKey()) {
    return Response.json({ error: 'کلید کاوه‌نگار در دسترس نیست' }, { status: 503 })
  }

  try {
    const result = await callKavenegar('account/info.json', {})
    const status = result.data?.return?.status
    if (status !== 200) {
      return Response.json(
        { error: result.data?.return?.message || 'خواندن اعتبار انجام نشد' },
        { status: 400 }
      )
    }

    return Response.json({
      remaincredit: result.data.entries.remaincredit
    })
  } catch {
    return Response.json({ error: 'ارتباط با کاوه‌نگار برقرار نشد' }, { status: 502 })
  }
}
