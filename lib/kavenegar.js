const BASE = 'https://api.kavenegar.com/v1'

export function hasApiKey() {
  return Boolean(process.env.KAVENEGAR_API_KEY)
}

function apiKey() {
  return process.env.KAVENEGAR_API_KEY || ''
}

export async function callKavenegar(path, params) {
  const key = apiKey()
  if (!key) {
    throw new Error('missing-key')
  }

  const body = new URLSearchParams()
  Object.entries(params || {}).forEach(([name, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      body.set(name, String(value))
    }
  })

  const res = await fetch(`${BASE}/${key}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store'
  })

  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  return { httpStatus: res.status, data }
}
