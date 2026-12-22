'use client'

import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  FileButton,
  Group,
  Modal,
  Pill,
  Progress,
  SimpleGrid,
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

const SAMPLE = '09121234567\n09129876543\n09351230000\n+989121110000\n12345'
const MAX_RECIPIENTS = 1000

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
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fileName, setFileName] = useState('')
  const [entries, setEntries] = useState([])
  const resetFile = useRef(null)
  const resultsBox = useRef(null)

  const parsed = useMemo(() => parsePhones(raw), [raw])
  const parts = useMemo(() => smsParts(message), [message])
  const canSend =
    parsed.valid.length > 0 &&
    parsed.valid.length <= MAX_RECIPIENTS &&
    message.trim().length > 0 &&
    message.length <= 1800 &&
    !busy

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
      setNotice(data.sample ? 'ارسال نمونه انجام شد' : 'پیامک‌ها به صف ارسال رفتند')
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
    <Container size="lg" py="xl">
      <Transition mounted transition="fade" duration={280}>
        {(styles) => (
          <Stack gap="lg" style={styles}>
            <Group justify="space-between" align="flex-start">
              <div>
                <Title order={2}>پیام‌گروه</Title>
                <Text c="dimmed" size="sm" mt={4}>
                  ارسال یک پیام به چند شماره
                </Text>
              </div>
              <Badge variant="light" color="gray" size="xl" radius="sm">
                اعتبار {credit == null ? '—' : `${fa(credit)} ریال`}
              </Badge>
            </Group>

            {sample && (
              <Alert color="gray" title="حالت نمونه">
                کلید کاوه‌نگار روی سرور نیست. ارسال واقعی انجام نمی‌شود.
              </Alert>
            )}

            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              <Card withBorder padding="lg" radius="md">
                <Stack gap="md">
                  <div>
                    <Title order={4}>گیرنده‌ها</Title>
                    <Text c="dimmed" size="sm" mt={6}>
                      شماره را دستی وارد کنید یا از فایل اکسل بخوانید.
                    </Text>
                  </div>

                  <Textarea
                    className="ltr-field"
                    label="فهرست شماره‌ها"
                    minRows={6}
                    autosize
                    value={raw}
                    onChange={(event) => setRaw(event.currentTarget.value)}
                    placeholder="09121234567"
                  />

                  <Group gap="xs">
                    <FileButton resetRef={resetFile} onChange={onExcel} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
                      {(props) => (
                        <Button {...props} variant="white" c="#111113">
                          انتخاب فایل اکسل
                        </Button>
                      )}
                    </FileButton>
                    <Button variant="light" color="gray" onClick={() => setRaw(SAMPLE)}>
                      شماره‌های نمونه
                    </Button>
                    <Button variant="default" onClick={() => setRaw(parsed.valid.join('\n'))}>
                      فقط معتبرها
                    </Button>
                    <Button
                      variant="subtle"
                      color="gray"
                      onClick={() => {
                        setRaw('')
                        setFileName('')
                        setNotice('')
                      }}
                    >
                      پاک کردن
                    </Button>
                  </Group>

                  {fileName && (
                    <Text size="sm" c="dimmed">
                      فایل: {fileName}
                    </Text>
                  )}

                  <SimpleGrid cols={3}>
                    <Card withBorder padding="sm" radius="md">
                      <Text size="xs" c="dimmed">
                        معتبر
                      </Text>
                      <Text fw={600}>{fa(parsed.valid.length)}</Text>
                    </Card>
                    <Card withBorder padding="sm" radius="md">
                      <Text size="xs" c="dimmed">
                        نامعتبر
                      </Text>
                      <Text fw={600}>{fa(parsed.invalid.length)}</Text>
                    </Card>
                    <Card withBorder padding="sm" radius="md">
                      <Text size="xs" c="dimmed">
                        تکراری
                      </Text>
                      <Text fw={600}>{fa(parsed.duplicates.length)}</Text>
                    </Card>
                  </SimpleGrid>

                  <Group gap={8}>
                    {parsed.valid.map((phone) => (
                      <Pill key={phone} withRemoveButton onRemove={() => removePhone(phone)}>
                        {phone}
                      </Pill>
                    ))}
                    {parsed.invalid.map((phone, index) => (
                      <Badge
                        key={`${phone}-${index}`}
                        color="red"
                        variant="light"
                        styles={{ root: { color: '#fecaca', background: '#3f1212' } }}
                      >
                        {phone}
                      </Badge>
                    ))}
                  </Group>
                </Stack>
              </Card>

              <Card withBorder padding="lg" radius="md">
                <Stack gap="md">
                  <div>
                    <Title order={4}>متن پیام</Title>
                    <Text c="dimmed" size="sm" mt={6}>
                      اگر حتی یک حرف فارسی باشد، پیامک فارسی حساب می‌شود.
                    </Text>
                  </div>

                  <Textarea
                    label="پیام"
                    minRows={6}
                    autosize
                    maxLength={1800}
                    value={message}
                    onChange={(event) => setMessage(event.currentTarget.value)}
                    placeholder="سلام، کلاس فردا ساعت ۱۰ برگزار می‌شود."
                  />

                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">
                      {fa(parts.len)} نویسه
                    </Text>
                    <Text size="sm" c="dimmed">
                      {fa(parts.parts || 0)} پیامک {parts.persian ? 'فارسی' : 'لاتین'}
                    </Text>
                  </Group>
                  <Progress value={fill} size="sm" radius="xl" />

                  <TextInput
                    className="ltr-field"
                    label="خط فرستنده"
                    value={sender}
                    onChange={(event) => setSender(event.currentTarget.value)}
                    placeholder="اختیاری"
                  />

                  <Card withBorder padding="md" radius="md" bg="dark.6">
                    <Text size="xs" c="dimmed" mb={8}>
                      پیش‌نمایش
                    </Text>
                    <Text className="phone-preview">{message.trim() || 'متن پیام اینجا دیده می‌شود'}</Text>
                    <Text size="xs" c="dimmed" mt="sm">
                      {sender.trim() || 'خط پیش‌فرض حساب'}
                    </Text>
                  </Card>
                </Stack>
              </Card>
            </SimpleGrid>

            <Card withBorder padding="md" radius="md" hiddenFrom="sm" pos="sticky" bottom={12} style={{ zIndex: 5 }}>
              <Stack gap="sm">
                <Text>{fa(parsed.valid.length)} گیرنده آماده</Text>
                <Button variant="white" c="#111113" fullWidth disabled={!canSend} loading={busy} onClick={() => setConfirm(true)}>
                  ارسال گروهی
                </Button>
              </Stack>
            </Card>
            <Card withBorder padding="md" radius="md" visibleFrom="sm">
              <Group justify="space-between">
                <Text>
                  {fa(parsed.valid.length)} گیرنده آماده
                  {parsed.valid.length > 200 ? '، ارسال در چند دسته انجام می‌شود' : ''}
                  {parsed.valid.length > MAX_RECIPIENTS ? '، سقف ۱۰۰۰ شماره است' : ''}
                </Text>
                <Button variant="white" c="#111113" disabled={!canSend} loading={busy} onClick={() => setConfirm(true)}>
                  ارسال گروهی
                </Button>
              </Group>
            </Card>

            {notice && (
              <Alert color="gray" withCloseButton onClose={() => setNotice('')}>
                {notice}
              </Alert>
            )}
            {error && (
              <Alert color="red" withCloseButton onClose={() => setError('')}>
                {error}
              </Alert>
            )}

            {entries.length > 0 && (
              <Card withBorder padding="lg" radius="md" ref={resultsBox}>
                <Title order={4} mb="md">
                  نتیجه ارسال
                </Title>
                <Table className="results-table" striped highlightOnHover>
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
              </Card>
            )}
          </Stack>
        )}
      </Transition>

      <Modal opened={confirm} onClose={() => setConfirm(false)} title="ارسال انجام شود؟" centered>
        <Stack>
          <Text c="dimmed">
            این پیام برای {fa(parsed.valid.length)} شماره فرستاده می‌شود و حدود {fa(parts.parts * parsed.valid.length)} پیامک حساب
            می‌شود.
            {sample ? ' الان حالت نمونه است و پیام واقعی نمی‌رود.' : ''}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(false)}>
              انصراف
            </Button>
            <Button variant="white" c="#111113" onClick={sendNow}>
              بله، بفرست
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  )
}
