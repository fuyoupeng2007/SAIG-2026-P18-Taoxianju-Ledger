import {randomBytes} from 'node:crypto'
const month=()=>new Date(Date.now()+28800000).toISOString().slice(0,7)
export default function Members({app,db,one,all,run,transaction,check}){
 for(const [table,cols] of Object.entries({members:['secret TEXT','birth INTEGER','sample INTEGER DEFAULT 0'],member_coupons:['issued TEXT','used_at INTEGER'],member_point_logs:['paid_cents INTEGER','spent INTEGER','discount_cents INTEGER','nonce TEXT']})){
 for(const col of cols)if(!all('PRAGMA table_info('+table+')').some(x=>x.name===col.split(' ')[0]))db.exec('ALTER TABLE '+table+' ADD COLUMN '+col)
 }
 db.exec('CREATE UNIQUE INDEX IF NOT EXISTS birthday_month ON member_coupons(member_id,issued);CREATE UNIQUE INDEX IF NOT EXISTS unique_visit ON member_point_logs(member_id,nonce);CREATE UNIQUE INDEX IF NOT EXISTS member_key ON members(secret)')
 if(!one('SELECT id FROM members WHERE sample=1'))transaction(()=>{
 for(let i=1;i<=8;i++){
 const visits=i<=5?2:1
 const id=run('INSERT INTO members(owner_account_id,name,points,sample) VALUES(1,?,?,1)','模拟街坊'+i,visits*16).lastInsertRowid
 for(let j=0;j<visits;j++)run('INSERT INTO member_point_logs(member_id,delta,created_at,paid_cents,spent,discount_cents) VALUES(?,16,?,1600,0,0)',id,Date.now()-(i+j*10)*86400000)
 }
 })
 function profile(id){
 const m=one('SELECT id,name,points,consent,birth FROM members WHERE id=?',id)
 const period=month()
 if(m.birth===Number(period.slice(-2)))run('INSERT OR IGNORE INTO member_coupons(member_id,value_cents,issued,expires_at) VALUES(?,500,?,?)',id,period,Date.UTC(Number(period.slice(0,4)),m.birth,1)-28800000)
 return {...m,period,coupon:one('SELECT id,value_cents,used_at FROM member_coupons WHERE member_id=? AND issued=?',id,period),visits:all('SELECT * FROM member_point_logs WHERE member_id=? ORDER BY id DESC',id),inbox:all('SELECT message,created_at FROM reminder_logs WHERE member_id=? ORDER BY id DESC',id)}
 }
 app.get('/api/club/stats',(_,res)=>{
 const rows=all('SELECT m.sample,m.consent,count(l.id) visits FROM members m LEFT JOIN member_point_logs l ON m.id=l.member_id AND l.paid_cents>0 WHERE m.owner_account_id=1 GROUP BY m.id')
 const buyers=rows.filter(x=>x.visits>0).length,repeats=rows.filter(x=>x.visits>=2).length
 res.json({members:rows.length,samples:rows.filter(x=>x.sample).length,buyers,repeats,consent:rows.filter(x=>x.consent).length,rate:buyers?(100*repeats/buyers).toFixed(1):'0.0'})
 })
 app.post('/api/club/join',(req,res)=>{
 const {birth=0,consent=false}=req.body
 check(Number.isInteger(birth)&&birth>=0&&birth<=12&&typeof consent==='boolean')
 const token=randomBytes(32).toString('hex')
 const id=run("INSERT INTO members(owner_account_id,name,secret,birth,consent) VALUES(1,'街坊',?,?,?)",token,birth,+consent).lastInsertRowid
 res.json({token,...profile(id)})
 })
 app.use('/api/club',(req,res,next)=>{
 const m=one('SELECT id FROM members WHERE secret=? AND sample=0',req.get('Authorization')||'')
 check(m,'CARD',401);req.member=m.id;next()
 })
 app.get('/api/club/me',(req,res)=>res.json(profile(req.member)))
 app.post('/api/club/consent',(req,res)=>{
 check(typeof req.body.enabled==='boolean')
 run('UPDATE members SET consent=? WHERE id=?',+req.body.enabled,req.member)
 res.json(profile(req.member))
 })
 app.post('/api/club/remind',(req,res)=>{
 const m=profile(req.member)
 check(m.consent===1,'NO_CONSENT',403)
 check(!m.inbox.length||m.inbox[0].created_at<Date.now()-86400000,'WAIT',409)
 run("INSERT INTO reminder_logs(member_id,created_at,message) VALUES(?,?,'街坊，路过陶仙居时，欢迎来吃碗热面。')",m.id,Date.now())
 res.json(profile(req.member))
 })
 app.post('/api/club/visit',(req,res)=>{
 const {nonce,total,spend,coupon}=req.body
 check(Number.isInteger(total)&&total>0&&total<=999999&&Number.isInteger(spend)&&spend>=0&&spend%100===0&&Number.isInteger(coupon)&&typeof nonce==='string'&&/^[a-f0-9-]{20,64}$/.test(nonce))
 const result=transaction(()=>{
 const m=profile(req.member)
 check(!m.visits.some(x=>x.nonce===nonce),'REPEAT',409)
 check(spend<=m.points,'POINTS',409)
 if(coupon){
 check(m.coupon?.id===coupon&&!m.coupon.used_at&&total>=1500,'COUPON',409)
 check(run('UPDATE member_coupons SET used_at=? WHERE member_id=? AND id=? AND used_at IS NULL AND expires_at>?',Date.now(),m.id,coupon,Date.now()).changes,'COUPON',409)
 }
 const discount=spend+(coupon?500:0),paid=total-discount
 check(paid>0,'BALANCE')
 const delta=Math.floor(paid/100)-spend
 run('INSERT INTO member_point_logs(member_id,delta,created_at,paid_cents,spent,discount_cents,nonce) VALUES(?,?,?,?,?,?,?)',m.id,delta,Date.now(),paid,spend,discount,nonce)
 run('UPDATE members SET points=points+? WHERE id=?',delta,m.id)
 return profile(m.id)
 })
 res.json(result)
 })
}