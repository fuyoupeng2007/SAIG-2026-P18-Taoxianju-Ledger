import {Brand} from './ui'
import type {ReactNode} from 'react'
import './desk.css'
export function Desk({no,title,sub,children,action}:{no:string;title:string;sub:string;children:ReactNode;action?:ReactNode}){
return <main className="workspace desk"><header className="row"><Brand/><div className="flex items-center gap-3"><a target="_top" href="/">掌柜首页</a>{action}</div></header>
<section className="bar"><small>陶仙居　/　店务手册　{no}</small><h1>{title}</h1><p>{sub}</p></section>{children}</main>}
export function Metrics({items}:{items:[string,string|number][]}){return <div className="stats">{items.map(([k,v])=><div key={k}><p>{k}</p><strong>{v}</strong></div>)}</div>}