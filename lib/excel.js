import { toEnglishDigits } from './phones.js'

export function phoneTokensFromSheets(sheets) {
  const tokens = []

  sheets.forEach((sheet) => {
    sheet.data.forEach((row) => {
      row.forEach((cell) => {
        if (cell == null || cell instanceof Date) return
        const text = String(cell).trim()
        const digits = toEnglishDigits(text).replace(/[^\d+]/g, '')
        if (digits.replace(/\D/g, '').length >= 5) tokens.push(text)
      })
    })
  })

  return tokens
}
