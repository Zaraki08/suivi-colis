import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
const ACT:Record<string,string>={create:'Création',update:'Modification',soft_delete:'Suppression (corbeille)',delete:'Suppression définitive',restore:'Restauration'}
const ENT:Record<string,string>={shipment:'Envoi',tracking_event:'Événement'}
const N=50
export default async function Audit({searchParams}:{searchParams:Promise<{e?:string;a?:string;page?:string}>}){
 const q=await searchParams;const s=await sb();const {data:ok}=await s.rpc('is_admin');if(!ok)redirect('/admin/login')
 const page=Math.max(1,Math.min(200,parseInt(q.page??'1')||1));const e=Object.keys(ENT).includes(q.e??'')?q.e:'',a=Object.keys(ACT).includes(q.a??'')?q.a:''
 let r=s.from('audit_logs').select('id,actor_id,action,entity_type,entity_id,before_data,after_data,created_at');if(e)r=r.eq('entity_type',e);if(a)r=r.eq('action',a)
 const [{data:rows},{data:prof}]=await Promise.all([r.order('created_at',{ascending:false}).range((page-1)*N,page*N-1),s.from('admin_profiles').select('user_id,display_name')])
 const who=new Map((prof??[]).map(p=>[p.user_id,p.display_name]));const f=(d:string)=>new Date(d).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'medium'})
 const href=(p:number)=>`/admin/audit?${new URLSearchParams({...(e?{e}:{}),...(a?{a}:{}),page:String(p)})}`
 return <main><header className="head"><h1>Journal d’audit</h1><p className="lede">Toutes les actions sensibles, de la plus récente à la plus ancienne</p></header>
 <form className="row filters" method="get"><select name="e" defaultValue={e} aria-label="Type"><option value="">Tous les types</option>{Object.entries(ENT).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
  <select name="a" defaultValue={a} aria-label="Action"><option value="">Toutes les actions</option>{Object.entries(ACT).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button>Filtrer</button></form>
 <div className="tblwrap"><table className="tbl"><thead><tr><th>Date</th><th>Action</th><th>Type</th><th>Élément</th><th>Champs modifiés</th><th>Auteur</th></tr></thead><tbody>
 {rows?.map(x=>{const d:any=x.after_data??x.before_data??{},b:any=x.before_data,n=d.tracking_number??d.title??String(x.entity_id??'').slice(0,8)
  const sid=x.entity_type==='shipment'?x.entity_id:d.shipment_id
  const ch=x.action==='update'&&b&&x.after_data?Object.keys(x.after_data).filter(k=>k!=='updated_at'&&JSON.stringify(x.after_data[k])!==JSON.stringify(b[k])):[]
  return <tr key={x.id}><td><small>{f(x.created_at)}</small></td><td>{ACT[x.action]??x.action}</td><td>{ENT[x.entity_type]??x.entity_type}</td>
   <td>{sid?<Link href={`/admin/envois/${sid}`}>{n}</Link>:n}</td><td><small>{ch.join(', ')||'—'}</small></td><td><small>{x.actor_id?(who.get(x.actor_id)||String(x.actor_id).slice(0,8)):'—'}</small></td></tr>})}
 </tbody></table>{!rows?.length&&<p className="card">Aucune entrée.</p>}</div>
 <p className="row">{page>1&&<Link className="linkbtn" href={href(page-1)}>← Plus récent</Link>}{rows?.length===N&&<Link className="linkbtn" href={href(page+1)}>Plus ancien →</Link>}</p></main>}
