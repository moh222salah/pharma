import pg from 'pg'; import crypto from 'crypto';
const url = process.env.DATABASE_URL;
const c = new pg.Client({connectionString:url, ssl:{rejectUnauthorized:false}});
await c.connect();
const uid = () => crypto.randomUUID();
const users = (await c.query('select id, name, role from users')).rows;
const owner = users.find(u=>u.role==='owner'), cashier = users.find(u=>u.role==='cashier'), mgr = users.find(u=>u.role==='manager'), ph = users.find(u=>u.role==='pharmacist');
const exist = (await c.query('select count(*)::int n from chat_conversations')).rows[0].n;
if (exist > 0) { console.log('CHATS already', exist); await c.end(); process.exit(0); }
const threads = [
  { other: cashier, msgs: [
    [cashier, 'صباح الخير، الوردية فتحت على ٥٠٠ ج.م'],
    [owner, 'تمام. فيه صنف ناقص على الرف؟'],
    [cashier, 'أوجمنتين ١ جم خلص من الرف، فيه ٦ علب في المخزن'],
    [owner, 'طلبت من المورد، هيوصل النهاردة'],
    [cashier, 'وصلت ٢٤ علبة، سجلت الاستلام'],
  ]},
  { other: mgr, msgs: [
    [mgr, 'تقرير فرع مدينة نصر الأسبوع ده جاهز'],
    [owner, 'ابعتلي أهم رقم'],
    [mgr, 'المبيعات ٤٨ ألف، والفرق في الدرج صفر'],
    [owner, 'كويس، راجع صلاحية أول ١٠ أصناف بكرة'],
    [mgr, 'تمام، هبعتلك قايمة المنتهي قريب'],
  ]},
  { other: ph, msgs: [
    [ph, 'في وصفة عايزة تأكيد على الجرعة'],
    [owner, 'ابعت التفاصيل'],
    [ph, 'طفل ٦ سنين، شراب مضاد حيوي ٥ مل ثلاث مرات'],
    [owner, 'مظبوط، سجلها على الفاتورة'],
  ]},
];
for (const t of threads) {
  const cid = uid();
  await c.query(`insert into chat_conversations (id,kind,created_by,created_at,updated_at) values ($1,'direct',$2,now()-interval '3 days',now())`,[cid, owner.id]);
  for (const u of [owner, t.other]) {
    await c.query(`insert into chat_members (conversation_id,user_id,member_role,joined_at,last_read_at,muted,favourite) values ($1,$2,'member',now()-interval '3 days',now(),false,false)`,[cid,u.id]);
  }
  let i = 0;
  for (const [who, body] of t.msgs) {
    await c.query(`insert into chat_messages (id,conversation_id,sender_id,message_type,body,created_at) values ($1,$2,$3,'text',$4,now()-interval '3 days' + ($5 || ' minutes')::interval)`,
      [uid(), cid, who.id, body, String(i*7+3)]);
    i++;
  }
}
console.log('CHATS', threads.length, 'messages', threads.reduce((a,t)=>a+t.msgs.length,0));
await c.end();
