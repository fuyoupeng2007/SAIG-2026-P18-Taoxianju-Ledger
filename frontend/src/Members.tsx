import {useEffect,useState} from 'react'
import {Desk,Metrics} from './Desk'
import {yuan} from '../../shared/menu.js'
type Member={id:number;points:number;birth:number;period:string;consent:number;coupon?:{id:number;used_at:number};inbox:{message:string;created_at:number}[];visits:{id:number;paid_cents:number;spent:number;delta:number;discount_cents:number}[]}
type Stats={buyers:number;members:number;repeats:number;consent:number;rate:string;samples:number}
const key='tao.club'
function nonce(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')}
export default function Members(){
 const [m,set]=useState<Member>(),[stats,S]=useState<Stats>(),[birth,B]=useState(0),[agree,A]=useState(false),[tab,T]=useState(0),[price,P]=useState('16'),[coupon,C]=useState(false),[spend,U]=useState(0),[msg,M]=useState(''),[busy,W]=useState(false),[bill,N]=useState(nonce)
 async function request(path:string,body?:object){
 W(true);M('')
 try{
 const r=await fetch('/api/club/'+path,{method:body?'POST':'GET',headers:{Authorization:localStorage.getItem(key)||'','Content-Type':'application/json'},body:JSON.stringify(body)})
 const x=await r.json()
 if(!r.ok){if(r.status===401){localStorage.removeItem(key);set(undefined)}M(({NO_CONSENT:'未同意，未发出提醒',WAIT:'24 小时内已提醒，未重复发送',REPEAT:'该笔已登记',POINTS:'积分不足',COUPON:'券已使用或未满足门槛'} as Record<string,string>)[x.code]||'请核对会员卡和金额');return}
 if(x.token)localStorage.setItem(key,x.token)
 set(x);if(path==='visit'){C(false);U(0);N(nonce());M('本笔已记入会员流水')}
 if(path==='consent')M(x.consent?'已订阅站内提醒':'已退订，不再发送提醒')
 }catch{M('连接中断，请刷新核对')}finally{W(false)}
 }
 const refresh=()=>fetch('/api/club/stats').then(r=>r.json()).then(S).catch(()=>M('无法获取统计'))
 useEffect(()=>{if(localStorage.getItem(key))request('me')},[])
 useEffect(()=>{refresh()},[tab,m])
 const [whole,part='']=price.split('.')
 const total=/^\d{1,4}(\.\d{1,2})?$/.test(price)?Number(whole)*100+Number(part.padEnd(2,'0')):0
 const paid=total-spend-(coupon?500:0)
 return <Desk no="21" title="街坊会员卡" sub="一碗面，一次相聚。入会自愿，提醒由你决定。">
 <div className="strip">{['我的会员卡','到店核销','店主复购'].map((x,i)=><button key={x} aria-pressed={tab===i} onClick={()=>{T(i);M('')}}>{x}</button>)}</div>
 {msg&&<div className="hint" role="status">{msg}</div>}
 {tab===2?stats&&<><Metrics items={[['入会人数',stats.members],['消费会员',stats.buyers],['复购会员',stats.repeats],['累计复购率',stats.rate+'%']]}/>
 <div className="cols"><section className="panel"><h2>来过几次？</h2>{[['来过一次',stats.buyers-stats.repeats],['来过两次及以上',stats.repeats],['暂未消费',stats.members-stats.buyers]].map(([t,n])=><div className="entry" key={t}><div className="row">{t}<b>{n} 人</b></div><div className="chart" style={{width:Number(n)/stats.members*100+'%'}}/></div>)}</section>
 <section className="panel"><h2>计算口径</h2><p>累计有两笔及以上有效消费的会员 ÷ 至少消费一次的会员。</p><div className="hint">{stats.repeats} ÷ {stats.buyers} = {stats.rate}%　含 {stats.samples} 位模拟会员</div><p>站内提醒已订阅 {stats.consent} 人。只显示汇总，未消费会员不计入分母。</p><button onClick={refresh}>刷新统计</button></section></div></>:!m?<section className="panel compact"><h2>自愿成为街坊会员</h2><p>不收手机号或姓名。卡凭证保存在本浏览器，清除网站数据后无法找回。</p>
 <label>生日月（可选）<select value={birth} onChange={e=>B(+e.target.value)}><option value={0}>不填写</option>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} 月</option>)}</select></label>
 <label className="strip"><input style={{width:22,flex:'none'}} type="checkbox" checked={agree} onChange={e=>A(e.target.checked)}/>同意站内到店提醒（可选，可随时退订）</label>
 <p>实付每满 1 元积 1 分，每 100 分抵 1 元。生日月领满 15 减 5 券。</p>
 <button className="primary w-full mt-4" disabled={busy} onClick={()=>request('join',{birth,consent:agree})}>自愿加入会员</button></section>:<>
 <Metrics items={[['街坊卡号','NO. '+String(m.id).padStart(4,'0')],['可用积分',m.points],['消费次数',m.visits.length],['生日券',m.coupon?m.coupon.used_at?'已核销':'可用 1 张':m.birth?m.birth+' 月发放':'未设置']]}/>
 <div className="cols">{tab===0?<><section className="panel"><h2>我的权益</h2><div className="hint"><h3>生日月 · 满 15 元减 5 元</h3><p>{m.coupon?m.period+' 月底前有效，每年一次':m.birth?'生日月打开本页领取':'入会未填写生日月'}</p></div><p>每笔实付整元计分，积分可与生日券一起使用。</p><button className="primary" onClick={()=>T(1)}>查看核销方式</button></section>
 <section className="panel"><h2>站内到店提醒</h2><p>{m.consent?'已同意，仅发到这张卡，每 24 小时至多一次。':'未订阅，不发送任何消息。'}</p><div className="strip"><button disabled={busy} className="green" onClick={()=>request('consent',{enabled:!m.consent})}>{m.consent?'一键退订':'同意站内提醒'}</button><button disabled={!m.consent||busy} onClick={()=>request('remind',{})}>模拟店主发送</button></div>
 {m.inbox.map(x=><div className="hint" key={x.created_at}>{x.message}<p>{new Date(x.created_at).toLocaleString()}</p></div>)}</section></>:<>
 <section className="panel"><h2>本次消费 · 模拟收银</h2><label>消费金额（元）<input value={price} onChange={e=>P(e.target.value)}/></label>
 <label className="strip"><input style={{width:24,flex:'none'}} type="checkbox" disabled={!m.coupon||!!m.coupon.used_at} checked={coupon} onChange={e=>C(e.target.checked)}/>使用生日券 · 满 15 减 5</label>
 <label>积分抵扣<select value={spend} onChange={e=>U(+e.target.value)}>{Array.from({length:1+Math.min(9999,Math.floor(m.points/100))},(_,i)=><option key={i} value={i*100}>{i*100} 分抵 {i} 元</option>)}</select></label>
 <div className="hint">实付 {yuan(Math.max(0,paid))}　新增 {Math.max(0,Math.floor(paid/100))} 分</div>
 <button className="primary w-full" disabled={busy||paid<=0||(coupon&&total<1500)} onClick={()=>request('visit',{total,spend,coupon:coupon?m.coupon?.id:0,nonce:bill})}>确认本次消费</button></section>
 <section className="panel"><h2>积分与核销记录</h2>{!m.visits.length&&<p>等待本次消费登记</p>}{m.visits.map(l=><div className="entry" key={l.id}><h3>实付 {yuan(l.paid_cents)} · 优惠 {yuan(l.discount_cents)}</h3><p>抵扣 {l.spent} 分　新增 {l.delta+l.spent} 分</p></div>)}</section></>}</div></>}
 </Desk>
}