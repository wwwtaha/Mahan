import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

const databaseUrl = process.env.DATABASE_URL?.trim() ?? ''
const published = (process.env.CURSOR_APP_ID?.trim() ?? '') !== ''
const cache = globalThis

export async function sql(text, params = []) {
  if (databaseUrl !== '') {
    const pool = await readyPool()
    return (await pool.query(text, params)).rows
  }

  const building =
    process.env.npm_lifecycle_event === 'build' || process.env.NEXT_PHASE === 'phase-production-build'
  if (published && !building) {
    throw new Error('DATABASE_URL is not set')
  }

  cache.dbLocal ??= startLocal().catch((error) => {
    cache.dbLocal = undefined
    throw error
  })
  return (await (await cache.dbLocal).query(text, params)).rows
}

export async function withTransaction(fn) {
  if (databaseUrl !== '') {
    const pool = await readyPool()
    const client = await pool.connect()
    try {
      await client.query('begin')
      const result = await fn(async (text, params = []) => (await client.query(text, params)).rows)
      await client.query('commit')
      return result
    } catch (error) {
      await client.query('rollback')
      throw error
    } finally {
      client.release()
    }
  }

  const db = await localDb()
  return db.transaction(async (tx) => fn(async (text, params = []) => (await tx.query(text, params)).rows))
}

async function readyPool() {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 })
  cache.dbReady ??= migratePostgres().catch((error) => {
    cache.dbReady = undefined
    throw error
  })
  await cache.dbReady
  return cache.dbPool
}

async function migrationFiles() {
  const dir = join(process.cwd(), 'migrations')
  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort()
  if (!files.length) throw new Error('migrations are missing')
  return files.map((file) => ({ file, path: join(dir, file) }))
}

async function migratePostgres() {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || databaseUrl
  })
  await client.connect()
  try {
    await client.query("set lock_timeout = '60s'")
    await client.query('begin')
    await client.query('select pg_advisory_xact_lock(7272741)')
    await client.query(
      'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())'
    )
    const done = new Set((await client.query('select name from schema_migrations')).rows.map((row) => row.name))
    for (const item of await migrationFiles()) {
      if (done.has(item.file)) continue
      await client.query(await readFile(item.path, 'utf8'))
      await client.query('insert into schema_migrations (name) values ($1)', [item.file])
    }
    await client.query('commit')
  } catch (error) {
    await client.query('rollback').catch(() => undefined)
    throw error
  } finally {
    await client.end()
  }
}

async function localDb() {
  const building =
    process.env.npm_lifecycle_event === 'build' || process.env.NEXT_PHASE === 'phase-production-build'
  if (published && !building) {
    throw new Error('DATABASE_URL is not set')
  }

  cache.dbLocal ??= startLocal().catch((error) => {
    cache.dbLocal = undefined
    throw error
  })
  return cache.dbLocal
}

async function startLocal() {
  const db = new PGlite(process.env.NODE_ENV === 'production' ? undefined : '.pglite')
  try {
    await db.exec('create table if not exists schema_migrations (name text primary key)')
    const done = new Set((await db.query('select name from schema_migrations')).rows.map((row) => row.name))
    for (const item of await migrationFiles()) {
      if (done.has(item.file)) continue
      const migration = await readFile(item.path, 'utf8')
      await db.transaction(async (tx) => {
        await tx.exec(migration)
        await tx.query('insert into schema_migrations (name) values ($1)', [item.file])
      })
    }
    return db
  } catch (error) {
    await db.close().catch(() => undefined)
    throw error
  }
}
