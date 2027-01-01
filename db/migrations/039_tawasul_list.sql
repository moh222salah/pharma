-- The chat list is per person, not per conversation: one member pins, favourites or archives a
-- conversation without changing it for anyone else in it.
alter table chat_members
  add column if not exists pinned_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists favourite boolean not null default false;

-- Reading a conversation's last message and searching inside it are the two queries the list runs
-- on every open, so both walk this index instead of the table.
create index if not exists chat_messages_conv_created_idx
  on chat_messages (conversation_id, created_at desc);
create index if not exists chat_messages_sender_idx
  on chat_messages (sender_id);
