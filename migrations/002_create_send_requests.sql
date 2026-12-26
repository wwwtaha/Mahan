create table if not exists send_requests (
  id serial primary key,
  user_id integer not null references users(id),
  message text not null,
  sender text not null default '',
  receptors text not null,
  recipient_count integer not null,
  parts integer not null,
  cost integer not null,
  status text not null default 'pending',
  error text,
  entries text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by integer references users(id)
);

create index if not exists send_requests_user_id_idx on send_requests (user_id);
create index if not exists send_requests_status_idx on send_requests (status);
