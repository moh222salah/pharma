-- The shop's own description is stored once, under `shop_profile`. He had already filled the name
-- and the WhatsApp number under the older `shop` row, so those are carried across instead of
-- asking him to type his own name again. Nothing is invented: an unfilled field stays empty.
insert into settings (key, value)
select 'shop_profile', jsonb_build_object(
  'identity', jsonb_build_object(
    'name_ar', coalesce(s.value->>'name_ar', ''),
    'name_en', coalesce(s.value->>'name_en', ''),
    'slogan', '',
    'phone', '',
    'whatsapp', coalesce(s.value->>'whatsapp', ''),
    'address', '',
    'tax_no', '',
    'cr_no', ''
  ),
  'currency', jsonb_build_object('code', 'EGP', 'symbol', 'ج.م', 'decimals', 2, 'position', 'after'),
  'receipt', jsonb_build_object('header', '', 'footer', '', 'show_logo', true, 'prefix', '', 'paper', '80mm'),
  'basics', jsonb_build_object('locale', 'ar', 'timezone', 'Africa/Cairo', 'date_format', 'dmy', 'tax_rate', 0),
  'logo', jsonb_build_object('light', null, 'dark', null)
)
from settings s
where s.key = 'shop'
on conflict (key) do nothing;
