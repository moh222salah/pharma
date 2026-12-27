-- A message carries the name its device gave it, so a resend can never post it twice.
alter table chat_messages add column if not exists client_id uuid;
create unique index if not exists chat_messages_client_idx on chat_messages(sender_id, client_id) where client_id is not null;
