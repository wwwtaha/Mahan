create table if not exists users (
  id serial primary key,
  username text not null unique,
  password_hash text not null,
  role text not null default 'user',
  credit integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id serial primary key,
  user_id integer not null references users(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_idx on sessions (user_id);
