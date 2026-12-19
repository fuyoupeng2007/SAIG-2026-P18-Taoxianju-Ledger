import express from 'express'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {createShop} from './backend/server.js'
import {openDb} from './backend/db.js'
const rooms=new Map(), app=express(), server=createServer(app)
const find=req=>rooms.get(/(?:^|; *)demo18=([a-f0-9-]+)/.exec(req.headers.cookie||'')?.[1])
function enter(res,id){
 res.cookie('demo18',id,{httpOnly:true,sameSite:'lax',secure:!!process.env.RENDER})
}
setInterval(()=>{
 for(const [id,r] of rooms){
  if(Date.now()-r.last<3600000)continue
  rooms.delete(id)
  for(const client of r.ws.clients)client.terminate()
  r.server.close()
 }
},60000).unref()
app.disable('x-powered-by')
app.get('/health',(_,res)=>res.json({ok:true}))
app.use('/assets',express.static('frontend/dist/assets'))
app.use((req,res,next)=>{
 res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
 if(req.headers.origin && !['https://'+req.headers.host,'http://'+req.headers.host].includes(req.headers.origin))return res.sendStatus(403)
 next()
})
app.get(['/','/ledger'],(req,res)=>{
 if(!find(req)){
  if(rooms.size>=80)return res.status(503).send('演示人数已满，请稍后再试')
  const id=randomUUID()
  rooms.set(id,{...createShop(openDb(':memory:'),true),id,last:Date.now(),writes:0})
  enter(res,id)
 }
 res.sendFile('frontend/dist/index.html',{root:process.cwd()})
})
app.use((req,res)=>{
 const r=find(req)
 if(!r)return res.sendStatus(401)
 r.last=Date.now()
 if(!/^\/api\/book(?:\/(?:auth|entry|seed|logout))?$/.test(req.path))return res.sendStatus(404)
 if(req.method!=='GET'&&(++r.writes>350||Number(req.headers['content-length']||0)>400000))return res.sendStatus(429)
 r.app(req,res)
})
server.on('upgrade',(req,socket,head)=>{
 const r=find(req)
 if(!r||req.url!=='/ws'||!req.headers.origin||!['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin))return socket.destroy()
 r.server.emit('upgrade',req,socket,head)
})
server.listen(process.env.PORT||18118,'0.0.0.0')

