-- Tawasul: private and group messaging, scoped to authenticated Pharma users.
create table if not exists chat_conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group')),
  title text,
  direct_key text unique,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chat_members (
  conversation_id uuid not null references chat_conversations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  muted boolean not null default false,
  primary key (conversation_id, user_id)
);
create index if not exists chat_members_user_idx on chat_members(user_id, joined_at desc);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references chat_conversations(id) on delete cascade,
  sender_id uuid not null references users(id),
  message_type text not null default 'text' check (message_type in ('text','product','announcement')),
  body text not null default '',
  product_id uuid references products(id) on delete set null,
  product_snapshot jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check (char_length(body) <= 4000)
);
create index if not exists chat_messages_conversation_idx on chat_messages(conversation_id, created_at desc);
create index if not exists chat_messages_sender_idx on chat_messages(sender_id, created_at desc);

create table if not exists chat_message_receipts (
  message_id uuid not null references chat_messages(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (message_id, user_id)
);
create index if not exists chat_receipts_user_idx on chat_message_receipts(user_id, read_at);

create table if not exists chat_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references chat_messages(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  storage_key text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);

create index if not exists chat_conversations_updated_idx on chat_conversations(updated_at desc);

-- Tawasul opens for every person who works a counter, a shelf or a branch: the conversation is
-- the shop's own internal channel, so the view permission is granted to the roles that exist.
insert into role_permissions (role_key, perm)
select r.key, 'chat.view' from roles r
 where r.key in ('owner','manager','cashier','pharmacist')
on conflict do nothing;

-- A conversation is read from its newest message, and an unread count asks for messages newer
-- than the member's own read mark. Both walk the same index.
create index if not exists chat_messages_conversation_asc_idx on chat_messages(conversation_id, created_at);
