'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { isMobile, normalizePhone, parsePhones, smsParts } from '../lib/phones'

const SAMPLE = '09121234567\n09129876543\n09351230000\n+989121110000\n12345'

function fa(value) {
  return Number(value || 0).toLocaleString('fa-IR')
}

export default function HomePage() {
  const [raw, setRaw] = useState('')
  const [message, setMessage] = useState('')
  const [sender, setSender] = useState('')
  const [credit, setCredit] = useState(null)
  const [sample, setSample] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [entries, setEntries] = useState([])
  const confirmBtn = useRef(null)
  const dialogBox = useRef(null)
  const resultsBox = useRef(null)

  const parsed = useMemo(() => parsePhones(raw), [raw])
  const parts = useMemo(() => smsParts(message), [message])
  const canSend = parsed.valid.length > 0 && parsed.valid.length <= 200 && message.trim().length > 0 && message.length <= 1800 && !busy

  useEffect(() => {
    fetch('/api/account')
      .then((res) => res.json())
      .then((data) => {
        if (data.error) return
        setCredit(data.remaincredit)
        setSample(Boolean(data.sample))
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(id)
  }, [toast])

  useEffect(() => {
    if (!confirm) return
    confirmBtn.current?.focus()
    function onKey(event) {
      if (event.key === 'Escape') setConfirm(false)
      if (event.key !== 'Tab' || !dialogBox.current) return
      const items = [...dialogBox.current.querySelectorAll('button')]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirm])

  useEffect(() => {
    if (!entries.length) return
    resultsBox.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [entries])

  function removePhone(phone) {
    const chunks = raw.split(/([\s,;،؛]+)/)
    let removed = false
    const next = chunks.filter((chunk) => {
      if (removed) return true
      if (/^[\s,;،؛]+$/.test(chunk)) return true
      if (isMobile(normalizePhone(chunk)) && normalizePhone(chunk) === phone) {
        removed = true
        return false
      }
      return true
    })
    setRaw(
      next
        .join('')
        .replace(/\n{2,}/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/^[\s,;،؛]+|[\s,;،؛]+$/g, '')
    )
  }

  async function sendNow() {
    setConfirm(false)
    setBusy(true)
    setError('')
    setEntries([])

    try {
      const res = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receptors: parsed.valid,
          message: message.trim(),
          sender: sender.trim()
        })
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'ارسال انجام نشد')
        return
      }
      setEntries(data.entries || [])
      setSample(Boolean(data.sample))
      setToast(data.sample ? 'ارسال نمونه انجام شد' : 'پیامک‌ها به صف ارسال رفتند')
    } catch {
      setError('ارتباط برقرار نشد')
    } finally {
      setBusy(false)
    }
  }

  const slot = parts.parts > 1 ? parts.limit : parts.persian ? 70 : 160
  const used = parts.len ? parts.len % slot || slot : 0
  const fill = slot ? Math.min(100, (used / slot) * 100) : 0

  return (
    <main className="page">
      <header className="top">
        <div className="brand">
          <div className="mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-4 3.2V6.5Z" stroke="white" strokeWidth="1.8" />
            </svg>
          </div>
          <div>
            <h1>پیام‌گروه</h1>
            <p>ارسال یک پیام به چند شماره، با کاوه‌نگار</p>
          </div>
        </div>
        <div className="credit" title="اعتبار باقی‌مانده">
          <span className={`dot ${sample ? '' : 'on'}`} />
          <span>اعتبار</span>
          <strong>{credit == null ? '—' : `${fa(credit)} ریال`}</strong>
        </div>
      </header>

      {sample && (
        <div className="banner">حالت نمونه فعال است. تا وقتی کلید کاوه‌نگار روی سرور نباشد، ارسال واقعی انجام نمی‌شود.</div>
      )}

      <section className="grid">
        <div className="card">
          <h2>گیرنده‌ها</h2>
          <p className="hint">شماره‌ها را با خط جدید، فاصله یا ویرگول جدا کنید. شماره‌های تکراری و نامعتبر جدا می‌شوند.</p>
          <label htmlFor="phones">فهرست شماره‌ها</label>
          <textarea
            id="phones"
            dir="ltr"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="09121234567&#10;09129876543"
          />
          <div className="row">
            <button className="btn" type="button" onClick={() => setRaw(SAMPLE)}>
              شماره‌های نمونه
            </button>
            <button className="btn ghost" type="button" onClick={() => setRaw(parsed.valid.join('\n'))}>
              فقط معتبرها
            </button>
            <button className="btn ghost" type="button" onClick={() => setRaw('')}>
              پاک کردن
            </button>
          </div>

          <div className="stats">
            <div className="stat">
              <span>معتبر</span>
              <b>{fa(parsed.valid.length)}</b>
            </div>
            <div className="stat">
              <span>نامعتبر</span>
              <b>{fa(parsed.invalid.length)}</b>
            </div>
            <div className="stat">
              <span>تکراری</span>
              <b>{fa(parsed.duplicates.length)}</b>
            </div>
          </div>

          <div className="chips">
            {parsed.valid.map((phone) => (
              <button className="chip" type="button" key={phone} onClick={() => removePhone(phone)}>
                {phone}
                <i>×</i>
              </button>
            ))}
            {parsed.invalid.map((phone, index) => (
              <span className="chip bad" key={`${phone}-${index}`}>
                {phone}
              </span>
            ))}
          </div>
        </div>

        <div className="side">
          <div className="card">
            <h2>متن پیام</h2>
            <p className="hint">اگر حتی یک حرف فارسی در متن باشد، پیامک فارسی حساب می‌شود.</p>
            <label htmlFor="message">پیام</label>
            <textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="سلام، کلاس فردا ساعت ۱۰ برگزار می‌شود."
              maxLength={1800}
            />
            <div className="meter">
              <span>{fa(parts.len)} نویسه</span>
              <span>
                {fa(parts.parts || 0)} پیامک {parts.persian ? 'فارسی' : 'لاتین'}
              </span>
            </div>
            <div className="bar" aria-hidden="true">
              <span style={{ width: `${fill}%` }} />
            </div>

            <div style={{ height: 14 }} />
            <label htmlFor="sender">خط فرستنده</label>
            <input
              id="sender"
              type="text"
              dir="ltr"
              inputMode="numeric"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="اختیاری، مثلاً ۱۰۰۰۴۳۴۶"
            />

            <div className="phone">
              <div className="phone-top" />
              <div className="bubble" key={message || 'empty'}>
                {message.trim() || 'پیش‌نمایش پیام اینجا دیده می‌شود'}
              </div>
              <small>{sender.trim() || 'خط پیش‌فرض حساب'}</small>
            </div>
          </div>
        </div>
      </section>

      <div className="sendbar">
        <div>
          <strong>{fa(parsed.valid.length)}</strong> گیرنده آماده
          {parsed.valid.length > 200 ? ' — سقف هر ارسال ۲۰۰ شماره است' : ''}
        </div>
        <button className={`send ${busy ? 'busy' : ''}`} type="button" disabled={!canSend} onClick={() => setConfirm(true)}>
          {busy ? 'در حال ارسال...' : 'ارسال گروهی'}
        </button>
      </div>

      {error && <div className="banner error">{error}</div>}

      {entries.length > 0 && (
        <section className="card results" ref={resultsBox}>
          <h2>نتیجه ارسال</h2>
          <table>
            <thead>
              <tr>
                <th>شماره</th>
                <th>وضعیت</th>
                <th>هزینه</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((item) => (
                <tr key={`${item.messageid}-${item.receptor}`}>
                  <td>{item.receptor}</td>
                  <td className="ok">{item.statustext}</td>
                  <td>{fa(item.cost)} ریال</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {confirm && (
        <div className="overlay" onClick={() => setConfirm(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" ref={dialogBox} onClick={(e) => e.stopPropagation()}>
            <h3 id="confirm-title">ارسال انجام شود؟</h3>
            <p>
              این پیام برای {fa(parsed.valid.length)} شماره فرستاده می‌شود و حدود {fa(parts.parts * parsed.valid.length)} پیامک حساب می‌شود.
              {sample ? ' الان حالت نمونه است و پیام واقعی نمی‌رود.' : ''}
            </p>
            <div className="row">
              <button className="send" type="button" ref={confirmBtn} onClick={sendNow}>
                بله، بفرست
              </button>
              <button className="btn ghost" type="button" onClick={() => setConfirm(false)}>
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </main>
  )
}
