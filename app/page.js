'use client'

import {
  Alert,
  Badge,
  Button,
  FileButton,
  Group,
  Modal,
  PasswordInput,
  Pill,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
  Transition
} from '@mantine/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import readXlsxFile from 'read-excel-file/browser'
import { phoneTokensFromSheets } from '../lib/excel'
import { isMobile, normalizePhone, parsePhones, smsParts } from '../lib/phones'

const MAX_RECIPIENTS = 1000

function fa(value) {
  return Number(value || 0).toLocaleString('fa-IR')
}

export default function HomePage() {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState(null)
  const [authMode, setAuthMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [raw, setRaw] = useState('')
  const [message, setMessage] = useState('')
  const [sender, setSender] = useState('')
  const [kavenegarCredit, setKavenegarCredit] = useState(null)
  const [busy, setBusy] = useState(false)
  const [compose, setCompose] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fileName, setFileName] = useState('')
  const [entries, setEntries] = useState([])
  const [users, setUsers] = useState([])
  const [grantName, setGrantName] = useState('')
  const [grantAmount, setGrantAmount] = useState('')
  const [grantBusy, setGrantBusy] = useState(false)
  const resetFile = useRef(null)
  const resultsBox = useRef(null)

  const parsed = useMemo(() => parsePhones(raw), [raw])
  const parts = useMemo(() => smsParts(message), [message])
  const cost = parts.parts * parsed.valid.length
  const canSend =
    parsed.valid.length > 0 &&
    parsed.valid.length <= MAX_RECIPIENTS &&
    message.trim().length > 0 &&
    message.length <= 1800 &&
    !busy

  useEffect(() => {
    fetch('/api/me')
      .then(async (res) => {
        const data = await res.json()
        if (res.ok) setUser(data.user)
      })
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (!user || user.role !== 'superadmin') return
    loadAdmin()
  }, [user])

  useEffect(() => {
    if (!entries.length) return
    resultsBox.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [entries])

  async function loadAdmin() {
    const [usersRes, accountRes] = await Promise.all([fetch('/api/admin/users'), fetch('/api/account')])
    const usersData = await usersRes.json().catch(() => ({}))
    const accountData = await accountRes.json().catch(() => ({}))
    if (usersRes.ok) setUsers(usersData.users || [])
    if (accountRes.ok) setKavenegarCredit(accountData.remaincredit)
    else setKavenegarCredit(null)
  }

  async function submitAuth(event) {
    event.preventDefault()
    setAuthBusy(true)
    setError('')
    try {
      const res = await fetch(authMode === 'login' ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'ورود انجام نشد')
        return
      }
      setUser(data.user)
      setPassword('')
      setNotice(data.user.role === 'superadmin' && authMode === 'register' ? 'حساب سوپرادمین ساخته شد' : '')
    } catch {
      setError('ارتباط برقرار نشد')
    } finally {
      setAuthBusy(false)
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
    setUsers([])
    setKavenegarCredit(null)
    setRaw('')
    setMessage('')
    setSender('')
    setEntries([])
    setNotice('')
    setError('')
    setCompose(false)
    setConfirm(false)
    setUsername('')
    setPassword('')
    setAuthMode('login')
    setGrantName('')
    setGrantAmount('')
  }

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

  async function onExcel(file) {
    setError('')
    setNotice('')
    if (!file) return

    if (file.size > 2 * 1024 * 1024) {
      setFileName('')
      setError('حجم فایل اکسل باید کمتر از ۲ مگابایت باشد')
      resetFile.current?.()
      return
    }

    try {
      const sheets = await readXlsxFile(file)
      const tokens = phoneTokensFromSheets(sheets).map((token) => {
        const phone = normalizePhone(token)
        return isMobile(phone) ? phone : token
      })
      setFileName(file.name)
      setEntries([])

      if (!tokens.length) {
        setError('در این فایل شماره‌ای پیدا نشد')
        return
      }

      const found = parsePhones(tokens.join('\n'))
      setRaw(tokens.join('\n'))
      setNotice(
        `${fa(found.valid.length)} شماره معتبر در فهرست است` +
          (found.invalid.length ? `، ${fa(found.invalid.length)} نامعتبر` : '') +
          (found.duplicates.length ? `، ${fa(found.duplicates.length)} تکراری` : '')
      )
    } catch {
      setFileName('')
      setError('خواندن فایل اکسل انجام نشد. فایل باید با پسوند xlsx باشد')
    } finally {
      resetFile.current?.()
    }
  }

  async function sendNow() {
    setBusy(true)
    setError('')
    setNotice('')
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
      if (typeof data.credit === 'number') {
        setUser((current) => (current ? { ...current, credit: data.credit } : current))
      }
      if (!res.ok) {
        setError(`ارسال انجام نشد. ${data.error || ''}`.trim())
        if (data.entries?.length) setEntries(data.entries)
        return
      }
      setEntries(data.entries || [])
      setNotice('پیامک‌ها به صف ارسال رفتند')
      setConfirm(false)
      setCompose(false)
      if (user?.role === 'superadmin') loadAdmin()
    } catch {
      setError('ارتباط برقرار نشد')
    } finally {
      setBusy(false)
    }
  }

  async function grantCredit(event) {
    event.preventDefault()
    setGrantBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/credit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: grantName, amount: grantAmount })
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'دادن اعتبار انجام نشد')
        return
      }
      setNotice(`به ${data.user.username} اعتبار داده شد`)
      setGrantAmount('')
      if (data.user.username === user.username) {
        setUser((current) => (current ? { ...current, credit: data.user.credit } : current))
      }
      await loadAdmin()
    } catch {
      setError('ارتباط برقرار نشد')
    } finally {
      setGrantBusy(false)
    }
  }

  const slot = parts.parts > 1 ? parts.limit : parts.persian ? 70 : 160
  const used = parts.len ? parts.len % slot || slot : 0
  const fill = slot ? Math.min(100, (used / slot) * 100) : 0

  if (!ready) {
    return <main className="page-shell" />
  }

  if (!user) {
    return (
      <main className="auth-shell">
        <form className="auth-card" onSubmit={submitAuth}>
          <Title order={2}>پیام‌گروه</Title>
          <p className="hint">{authMode === 'login' ? 'برای ارسال پیامک وارد شوید' : 'حساب تازه بسازید'}</p>
          <Stack mt="lg">
            <TextInput
              label="نام کاربری"
              value={username}
              onChange={(event) => setUsername(event.currentTarget.value)}
              autoComplete="username"
            />
            <PasswordInput
              label="رمز"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
            />
            {error && (
              <Alert color="red" withCloseButton onClose={() => setError('')}>
                {error}
              </Alert>
            )}
            <Button className="btn-primary" type="submit" loading={authBusy}>
              {authMode === 'login' ? 'ورود' : 'ساخت حساب'}
            </Button>
            <Button
              className="btn-secondary"
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login')
                setError('')
              }}
            >
              {authMode === 'login' ? 'ساخت حساب' : 'ورود'}
            </Button>
          </Stack>
        </form>
      </main>
    )
  }

  return (
    <main className="page-shell">
      <Transition mounted transition="fade" duration={280}>
        {(styles) => (
          <div style={styles}>
            <header className="topbar">
              <div>
                <Title order={2}>پیام‌گروه</Title>
                <p className="hint">ارسال یک پیام به چند شماره</p>
              </div>
              <div className="topbar-side">
                <div className="credit">
                  {user.username}
                  <span>
                    {user.role === 'superadmin' ? 'سوپرادمین' : 'کاربر'}، اعتبار {fa(user.credit)}
                  </span>
                </div>
                <Button className="btn-secondary" onClick={logout}>
                  خروج
                </Button>
              </div>
            </header>

            {notice && (
              <Alert color="gray" withCloseButton onClose={() => setNotice('')} mb="md">
                {notice}
              </Alert>
            )}
            {error && !compose && !confirm && (
              <Alert color="red" withCloseButton onClose={() => setError('')} mb="md">
                {error}
              </Alert>
            )}

            <div className="send-bar">
              <Button className="btn-primary send-open" onClick={() => setCompose(true)}>
                ارسال گروهی
              </Button>
              <div>
                <b>{fa(parsed.valid.length)} گیرنده آماده</b>
                <p className="hint">
                  {message.trim()
                    ? `${fa(parts.parts || 0)} پیامک، هزینه ${fa(cost)} اعتبار`
                    : 'برای نوشتن پیام، پنجره ارسال را باز کنید'}
                </p>
              </div>
            </div>

            <section className="layout">
              <div className="panel">
                <h2>گیرنده‌ها</h2>
                <p className="hint">شماره را دستی وارد کنید یا از فایل اکسل بخوانید.</p>

                <div style={{ marginTop: 14 }}>
                  <Textarea
                    className="phones-field"
                    label="فهرست شماره‌ها"
                    autosize
                    minRows={6}
                    maxRows={8}
                    value={raw}
                    onChange={(event) => setRaw(event.currentTarget.value)}
                    placeholder="شماره‌ها را اینجا بنویسید"
                    onBlur={(event) => {
                      event.currentTarget.scrollTop = 0
                    }}
                  />
                </div>

                <div className="actions">
                  <div className="excel-action">
                    <FileButton
                      resetRef={resetFile}
                      onChange={onExcel}
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    >
                      {(props) => (
                        <Button {...props} className="btn-secondary">
                          انتخاب فایل اکسل
                        </Button>
                      )}
                    </FileButton>
                  </div>
                  <Button className="btn-secondary" onClick={() => setRaw(parsed.valid.join('\n'))}>
                    فقط معتبرها
                  </Button>
                  <Button
                    className="btn-secondary"
                    onClick={() => {
                      setRaw('')
                      setFileName('')
                      setNotice('')
                    }}
                  >
                    پاک کردن
                  </Button>
                </div>

                {fileName && <p className="hint">فایل: {fileName}</p>}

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
                    <Pill key={phone} withRemoveButton onRemove={() => removePhone(phone)}>
                      {phone}
                    </Pill>
                  ))}
                  {parsed.invalid.map((phone, index) => (
                    <Badge
                      key={`${phone}-${index}`}
                      styles={{ root: { color: '#fecaca', background: '#3f1212', minHeight: 34 } }}
                    >
                      {phone}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="panel preview">
                <h2>پیش‌نمایش</h2>
                <p className="hint">متن و خط فرستنده را در پنجره ارسال تنظیم کنید.</p>
                <div className="preview-box">
                  <div className="phone-preview">{message.trim() || 'متن پیام اینجا دیده می‌شود'}</div>
                  <div className="preview-sender">{sender.trim() || 'خط پیش‌فرض حساب'}</div>
                </div>
              </div>
            </section>

            {user.role === 'superadmin' && (
              <section className="panel admin-panel">
                <div className="admin-head">
                  <div>
                    <h2>کاربران</h2>
                    <p className="hint">اعتبار ارسال را به حساب‌ها بدهید.</p>
                  </div>
                  <div className="credit">
                    مانده کاوه‌نگار {kavenegarCredit == null ? 'در دسترس نیست' : `${fa(kavenegarCredit)} ریال`}
                  </div>
                </div>

                <form className="grant-form" onSubmit={grantCredit}>
                  <TextInput
                    label="نام کاربری"
                    value={grantName}
                    onChange={(event) => setGrantName(event.currentTarget.value)}
                  />
                  <TextInput
                    label="اعتبار"
                    value={grantAmount}
                    onChange={(event) => setGrantAmount(event.currentTarget.value)}
                    inputMode="numeric"
                  />
                  <Button className="btn-primary" type="submit" loading={grantBusy}>
                    دادن اعتبار
                  </Button>
                </form>

                <Table className="results-table" mt="md" striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>نام کاربری</Table.Th>
                      <Table.Th>نقش</Table.Th>
                      <Table.Th>اعتبار</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {users.map((item) => (
                      <Table.Tr key={item.id}>
                        <Table.Td>{item.username}</Table.Td>
                        <Table.Td>{item.role === 'superadmin' ? 'سوپرادمین' : 'کاربر'}</Table.Td>
                        <Table.Td>{fa(item.credit)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </section>
            )}

            {entries.length > 0 && (
              <div className="panel results" ref={resultsBox}>
                <h2>نتیجه ارسال</h2>
                <Table className="results-table" mt="md" striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>شماره</Table.Th>
                      <Table.Th>وضعیت</Table.Th>
                      <Table.Th>هزینه</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {entries.map((item) => (
                      <Table.Tr key={`${item.messageid}-${item.receptor}`}>
                        <Table.Td>{item.receptor}</Table.Td>
                        <Table.Td>{item.statustext}</Table.Td>
                        <Table.Td>{fa(item.cost)} ریال</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </div>
            )}
          </div>
        )}
      </Transition>

      <Modal
        opened={compose}
        onClose={() => {
          if (busy) return
          setCompose(false)
          setConfirm(false)
          setError('')
        }}
        title={confirm ? 'ارسال انجام شود؟' : 'ارسال گروهی'}
        centered
        size="lg"
      >
        {confirm ? (
          <Stack>
            <Text c="dimmed">
              این پیام برای {fa(parsed.valid.length)} شماره فرستاده می‌شود و {fa(cost)} اعتبار کم می‌کند.
            </Text>
            {error && (
              <Alert color="red" withCloseButton onClose={() => setError('')}>
                {error}
              </Alert>
            )}
            <Group justify="flex-end">
              <Button className="btn-secondary" onClick={() => setConfirm(false)}>
                بازگشت
              </Button>
              <Button className="btn-primary" loading={busy} onClick={sendNow}>
                بله، بفرست
              </Button>
            </Group>
          </Stack>
        ) : (
          <Stack>
            {error && (
              <Alert color="red" withCloseButton onClose={() => setError('')}>
                {error}
              </Alert>
            )}
            <Textarea
              label="پیام"
              minRows={4}
              maxRows={8}
              autosize
              maxLength={1800}
              value={message}
              onChange={(event) => setMessage(event.currentTarget.value)}
              placeholder="سلام، کلاس فردا ساعت ۱۰ برگزار می‌شود."
            />
            <div className="dock-meta">
              <span>
                {fa(parts.len)} نویسه، {fa(parts.parts || 0)} پیامک {parts.persian ? 'فارسی' : 'لاتین'}
              </span>
              <span>
                {fa(parsed.valid.length)} گیرنده، {fa(cost)} اعتبار
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${fill}%` }} />
            </div>
            <TextInput
              className="ltr-field"
              label="خط فرستنده"
              value={sender}
              onChange={(event) => setSender(event.currentTarget.value)}
              placeholder="اختیاری"
            />
            {user.credit < cost && message.trim() && parsed.valid.length > 0 && (
              <Text c="dimmed" size="sm">
                اعتبار فعلی {fa(user.credit)} است و برای این ارسال کافی نیست.
              </Text>
            )}
            <Group justify="flex-end">
              <Button
                className="btn-secondary"
                onClick={() => {
                  setCompose(false)
                  setError('')
                }}
              >
                بستن
              </Button>
              <Button className="btn-primary" disabled={!canSend} onClick={() => setConfirm(true)}>
                ادامه
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </main>
  )
}
