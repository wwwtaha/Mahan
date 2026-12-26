import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { sql } from './db.js'

const scrypt = promisify(scryptCb)
const COOKIE = 'payam_session'
const SESSION_DAYS = 30

export function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase()
}

export function validUsername(value) {
  return /^[\p{L}\p{N}_]{3,32}$/u.test(value)
}

export function validPassword(value) {
  const password = String(value || '')
  return password.length >= 6 && password.length <= 72
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await scrypt(password, salt, 64)
  return `scrypt$${salt}$${hash.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  const [kind, salt, hex] = String(stored || '').split('$')
  if (kind !== 'scrypt' || !salt || !hex) return false
  const hash = await scrypt(password, salt, 64)
  const left = Buffer.from(hex, 'hex')
  return left.length === hash.length && timingSafeEqual(left, hash)
}

export function publicUser(row) {
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    credit: Number(row.credit || 0)
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function readCookie(req) {
  const header = req.headers.get('cookie') || ''
  const parts = header.split(';')
  for (const part of parts) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return decodeURIComponent(rest.join('='))
  }
  return ''
}

export function sessionCookie(token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export function clearSessionCookie() {
  return sessionCookie('', 0)
}

export async function createSession(userId) {
  const token = randomBytes(32).toString('hex')
  await sql(
    `insert into sessions (user_id, token_hash, expires_at)
     values ($1, $2, now() + ($3::int * interval '1 day'))`,
    [userId, hashToken(token), SESSION_DAYS]
  )
  return token
}

export async function destroySession(req) {
  const token = readCookie(req)
  if (!token) return
  await sql('delete from sessions where token_hash = $1', [hashToken(token)])
}

export async function currentUser(req) {
  const token = readCookie(req)
  if (!token) return null
  const rows = await sql(
    `select users.id, users.username, users.role, users.credit
     from sessions
     join users on users.id = sessions.user_id
     where sessions.token_hash = $1 and sessions.expires_at > now()`,
    [hashToken(token)]
  )
  return publicUser(rows[0])
}

export function unauthorized() {
  return Response.json({ error: 'ابتدا وارد شوید' }, { status: 401, headers: { 'cache-control': 'private, no-store' } })
}

export function forbidden() {
  return Response.json({ error: 'دسترسی ندارید' }, { status: 403, headers: { 'cache-control': 'private, no-store' } })
}

export function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', ...extraHeaders }
  })
}
