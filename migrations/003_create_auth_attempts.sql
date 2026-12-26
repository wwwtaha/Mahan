create table if not exists auth_attempts (
  id serial primary key,
  bucket text not null,
  created_at timestamptz not null default now()
);

create index if not exists auth_attempts_bucket_idx on auth_attempts (bucket, created_at);
