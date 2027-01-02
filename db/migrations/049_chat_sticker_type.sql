-- A sticker is a message like any other: it persists, syncs and shows in the thread list. The
-- message type column allows the values the app can render, so it gains 'sticker' here.
alter table chat_messages drop constraint if exists chat_messages_message_type_check;
alter table chat_messages add constraint chat_messages_message_type_check
  check (message_type = any (array['text','product','announcement','voice','photo','file','sticker']));
