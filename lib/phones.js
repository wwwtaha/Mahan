export function toEnglishDigits(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
}

export function normalizePhone(raw) {
  let phone = toEnglishDigits(raw).trim()
  phone = phone.replace(/[^\d+]/g, '')

  if (phone.startsWith('+98')) phone = '0' + phone.slice(3)
  else if (phone.startsWith('0098')) phone = '0' + phone.slice(4)
  else if (phone.startsWith('98') && phone.length === 12) phone = '0' + phone.slice(2)
  else if (phone.startsWith('9') && phone.length === 10) phone = '0' + phone

  return phone
}

export function isMobile(phone) {
  return /^09\d{9}$/.test(phone)
}

export function parsePhones(text) {
  const parts = toEnglishDigits(text)
    .split(/[\s,;،؛\n\r\t]+/)
    .map((item) => item.trim())
    .filter(Boolean)

  const seen = new Set()
  const valid = []
  const invalid = []
  const duplicates = []

  parts.forEach((part) => {
    const phone = normalizePhone(part)
    if (!isMobile(phone)) {
      invalid.push(part)
      return
    }
    if (seen.has(phone)) {
      duplicates.push(phone)
      return
    }
    seen.add(phone)
    valid.push(phone)
  })

  return { valid, invalid, duplicates }
}

export function smsParts(message) {
  const text = String(message || '')
  const persian = /[^\u0000-\u007f]/.test(text)
  const len = text.length

  if (!len) return { len: 0, parts: 0, persian, limit: persian ? 70 : 160 }

  if (persian) {
    if (len <= 70) return { len, parts: 1, persian, limit: 70 }
    return { len, parts: Math.ceil(len / 67), persian, limit: 67 }
  }

  if (len <= 160) return { len, parts: 1, persian, limit: 160 }
  return { len, parts: Math.ceil(len / 153), persian, limit: 153 }
}
