-- A chat people actually work in: a message can answer another message, carry a voice note or a
-- photograph, be reacted to, and the person on the other side can see that someone is typing.
alter table chat_messages
  add column if not exists reply_to_id uuid references chat_messages(id) on delete set null,
  add column if not exists link_preview jsonb;

-- The old constraint named three kinds; a voice note and a photograph are messages too.
alter table chat_messages drop constraint if exists chat_messages_message_type_check;
alter table chat_messages add constraint chat_messages_message_type_check
  check (message_type in ('text','product','announcement','voice','photo','file'));

-- The bytes live beside the message so the shop needs no bucket to send a photograph: an 80mm
-- shop floor sends short clips, and a row is simpler than a storage account nobody set up.
alter table chat_attachments
  add column if not exists bytes bytea,
  add column if not exists duration_ms integer,
  add column if not exists peaks jsonb,
  add column if not exists width integer,
  add column if not exists height integer;
alter table chat_attachments alter column storage_key drop not null;
-- The bytes are uploaded first and joined to the message that carries them a moment later.
alter table chat_attachments alter column message_id drop not null;

create table if not exists chat_reactions (
  message_id uuid not null references chat_messages(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists chat_reactions_message_idx on chat_reactions(message_id);

-- Presence is per conversation, not per person globally: the shop wants to know that the cashier
-- in the other branch is typing in this chat, and nothing about where else they are.
create table if not exists chat_presence (
  conversation_id uuid not null references chat_conversations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  typing_at timestamptz,
  seen_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists chat_presence_conv_idx on chat_presence(conversation_id, seen_at desc);
