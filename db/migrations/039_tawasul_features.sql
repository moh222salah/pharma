-- Tawasul: replies, reactions, stars, pins, presence and small media. Additive only.
alter table chat_messages add column if not exists reply_to uuid references chat_messages(id) on delete set null;
alter table chat_messages add column if not exists forwarded boolean not null default false;
alter table chat_messages add column if not exists changed_at timestamptz not null default now();
alter table chat_messages drop constraint if exists chat_messages_message_type_check;
alter table chat_messages add constraint chat_messages_message_type_check
  check (message_type in ('text','product','announcement','image','audio'));
create index if not exists chat_messages_changed_idx on chat_messages(conversation_id, changed_at);

alter table chat_members add column if not exists pinned_at timestamptz;
alter table chat_members add column if not exists archived_at timestamptz;
alter table chat_members add column if not exists typing_at timestamptz;

-- Media is compressed on the device and kept beside its message; there is no object store.
alter table chat_attachments add column if not exists data bytea;
alter table chat_attachments add column if not exists meta jsonb;
create index if not exists chat_attachments_message_idx on chat_attachments(message_id);

create table if not exists chat_reactions (
  message_id uuid not null references chat_messages(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists chat_stars (
  user_id uuid not null references users(id) on delete cascade,
  message_id uuid not null references chat_messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

create table if not exists chat_presence (
  user_id uuid primary key references users(id) on delete cascade,
  seen_at timestamptz not null default now()
);
