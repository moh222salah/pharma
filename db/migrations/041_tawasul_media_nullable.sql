-- The bytes of a photograph or a voice note are uploaded before the message that carries them
-- exists, so the attachment row is written first and joined to its message a moment later.
alter table chat_attachments alter column message_id drop not null;
