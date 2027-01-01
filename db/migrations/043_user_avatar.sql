-- A person may put a photo on their account. It is optional: without one the chat draws the mark
-- of their role, so a conversation never shows a blank square.
alter table users add column if not exists avatar_url text;
