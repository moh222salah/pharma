-- A search is a substring match over every message the shop has ever exchanged, so a plain scan of
-- chat_messages grows with the conversation history. Trigram indexes make the same match an index
-- lookup. Both steps are guarded: a database whose role cannot create an extension keeps working,
-- just without the speed-up, and nothing here changes a single row.
do $$ begin
  create extension if not exists pg_trgm;
exception when others then null; end $$;

do $$ begin
  create index if not exists chat_messages_body_trgm on chat_messages using gin (body gin_trgm_ops);
exception when others then null; end $$;

do $$ begin
  create index if not exists chat_conversations_title_trgm on chat_conversations using gin (title gin_trgm_ops);
exception when others then null; end $$;

do $$ begin
  create index if not exists users_name_trgm on users using gin (name gin_trgm_ops);
exception when others then null; end $$;
