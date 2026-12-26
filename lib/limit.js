import { sql } from './db.js'

export async function tooManyAttempts(bucket, limit, windowMinutes) {
  await sql('delete from auth_attempts where created_at < now() - interval \'1 day\'')

  const rows = await sql(
    `select count(*)::int as count
     from auth_attempts
     where bucket = $1 and created_at > now() - ($2::int * interval '1 minute')`,
    [bucket, windowMinutes]
  )

  if (Number(rows[0]?.count || 0) >= limit) return true

  await sql('insert into auth_attempts (bucket) values ($1)', [bucket])
  return false
}
