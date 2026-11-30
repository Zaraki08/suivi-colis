import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
const MODE:Record<string,string>={air:'Aérien',sea:'Maritime',road:'Routier',postal:'Postal',other:'Autre'}
const ACT:Record<string,string>={create:'Création',update:'Modification',soft_delete:'Suppression',delete:'Suppression',restore:'Restauration'}
const ENT:Record<string,string>={shipment:'envoi',tracking_event:'événement'}
function Bars({data,warn=[],ok=[]}:{data:[string,number][];warn?:string[];ok?:string[]}){const m=Math.max(1,...data.map(d=>d[1]))
 if(!data.length)return <p><small>Pas encore de données.</small></p>
 return <div>{data.map(([k,v])=><div className="bar" key={k}><span>{k}</span><div><i className={warn.includes(k)?'w':ok.includes(k)?'ok':''} style={{width:`${(v/m)*100}%`}}/></div><b>{v}</b></div>)}</div>}
export default async function Dashboard({searchParams}:{searchParams:Promise<{p?:string}>}){
 const q=await searchParams;const days=[7,30,90,365].includes(Number(q.p))?Number(q.p):null
 const s=await sb();const {data:d,error}=await s.rpc('admin_stats',{p_days:days});if(error||!d)redirect('/admin/login')
 const months:{m:string;n:number}[]=d.by_month;const mm=Math.max(1,...months.map(x=>x.n))
 const rate=d.total?Math.round((d.delivered/d.total)*100):0
 const kpis:[string,string|number][]=[['Envois',d.total],['En cours',d.active],['Livrés',`${d.delivered} (${rate} %)`],['Retards et incidents',d.problems],['Événements (7 jours)',d.events_7d],['Délai moyen de livraison',d.avg_days==null?'—':`${d.avg_days} j`],['Sans mise à jour (7 j)',d.stale],['Événements masqués',d.hidden_events],['Clôturés',d.closed],['Dans la corbeille',d.trash]]
 return <main><header className="head"><h1>Tableau de bord</h1><p className="lede">{new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</p></header>
 <div className="toolbar"><nav className="chips" aria-label="Période">{([[null,'Tout'],[7,'7 jours'],[30,'30 jours'],[90,'90 jours'],[365,'12 mois']] as [number|null,string][]).map(([v,l])=><Link key={l} href={v?`/admin?p=${v}`:'/admin'} aria-current={days===v?'true':undefined}>{l}</Link>)}</nav>
  <div className="qa"><Link className="linkbtn pri" href="/admin/envois?new=1">+ Nouvel envoi</Link><Link className="linkbtn" href="/admin/envois">Tous les envois</Link><Link className="linkbtn" href="/admin/envois?trash=1">Corbeille ({d.trash})</Link><Link className="linkbtn" href="/admin/audit">Journal d’audit</Link><a className="linkbtn" href="/admin/export">Exporter en CSV</a></div></div>
 <section className="kpis" aria-label="Indicateurs">{kpis.map(([k,v])=><div className={`card kpi${((k.startsWith('Retards')&&d.problems>0)||(k.startsWith('Sans')&&d.stale>0))?' alert':''}`} key={k}><small>{k}</small><div className="status">{v}</div></div>)}</section>
 {d.watch.length>0&&<section className="card watch"><h2>À surveiller</h2><ul className="feed">{d.watch.map((w:any)=><li key={w.tn}><strong>{w.tn}</strong> — {w.status}<small> — dernière mise à jour {new Date(w.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}</small></li>)}</ul></section>}
 <div className="grid2">
  <section className="card"><h2>Envois par statut</h2><Bars data={Object.entries(d.by_status) as [string,number][]} warn={['Retardé','Incident',"En attente d'informations"]} ok={['Livré']}/></section>
  <section className="card"><h2>Envois par mode</h2><Bars data={(Object.entries(d.by_mode) as [string,number][]).map(([k,v])=>[MODE[k]??k,v])}/></section>
  <section className="card"><h2>Créations sur 6 mois</h2><div className="cols" role="img" aria-label="Envois créés par mois">{months.map(x=><div key={x.m}><b>{x.n}</b><i style={{height:`${(x.n/mm)*100}%`}}/><small>{x.m.slice(5)}/{x.m.slice(2,4)}</small></div>)}</div></section>
  <section className="card"><h2>Principales destinations</h2><Bars data={d.top_countries.map((c:any)=>[c.name,c.n])}/></section>
  <section className="card"><h2>Principales origines</h2><Bars data={d.top_origins.map((c:any)=>[c.name,c.n])}/></section>
  <section className="card"><h2>Événements saisis (14 jours)</h2><div className="cols" role="img" aria-label="Événements par jour">{d.events_14d.map((x:any)=><div key={x.d}><b>{x.n}</b><i style={{height:`${(x.n/Math.max(1,...d.events_14d.map((e:any)=>e.n)))*100}%`}}/><small>{x.d.slice(8)}</small></div>)}</div></section>
 </div>
 <section className="card"><h2>Activité récente</h2>{d.recent.length?<ul className="feed">{d.recent.map((r:any,i:number)=><li key={i}>{ACT[r.action]??r.action} d’un {ENT[r.entity]??r.entity}<small> — {new Date(r.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}</small></li>)}</ul>:<p><small>Aucune action enregistrée.</small></p>}</section></main>}
