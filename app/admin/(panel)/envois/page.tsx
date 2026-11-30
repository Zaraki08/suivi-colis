import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
import { ST, MODES } from '@/lib/constants'
import ConfirmButton from '@/components/ConfirmButton'
import { createShipment, setActive, softDelete, restoreShipment } from './actions'
type P={q?:string;s?:string;trash?:string;err?:string;new?:string}
export default async function Envois({searchParams}:{searchParams:Promise<P>}){
 const q=await searchParams;const s=await sb();const {data:ok}=await s.rpc('is_admin');if(!ok)redirect('/admin/login')
 const trash=q.trash==='1';const term=(q.q??'').replace(/[^A-Za-z0-9-]/g,'')
 let r=s.from('shipments').select('id,tracking_number,status,transport_mode,origin_city,destination_city,is_active,updated_at')
 r=trash?r.not('deleted_at','is',null):r.is('deleted_at',null)
 if(term)r=r.ilike('tracking_number',`%${term}%`);if(q.s&&(ST as readonly string[]).includes(q.s))r=r.eq('status',q.s)
 const {data:list}=await r.order('updated_at',{ascending:false}).limit(200)
 const {data:pays}=await s.from('countries').select('code,name_fr').order('name_fr');const opts=pays?.map(p=><option key={p.code} value={p.code}>{p.name_fr}</option>)
 const f=(d:string)=>new Date(d).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})
 return <main><header className="head"><h1>{trash?'Corbeille':'Envois'}</h1><p className="lede">{list?.length??0} résultat(s)</p></header>
 {q.err&&<p className="err" role="alert">{q.err==='migr'?'La base de données n’est pas à jour : exécutez le fichier supabase/tracking_number.sql dans Supabase (SQL Editor), puis réessayez.':q.err==='val'?'Champs invalides : vérifiez le mode de transport, les villes et les pays.':'Action refusée. Réessayez ; si cela continue, regardez le message dans le terminal où tourne npm run dev.'}</p>}
 <form className="row filters" method="get"><input name="q" defaultValue={term} placeholder="Rechercher un numéro" aria-label="Rechercher"/>
  <select name="s" defaultValue={q.s??''} aria-label="Statut"><option value="">Tous les statuts</option>{ST.map(t=><option key={t}>{t}</option>)}</select>
  {trash&&<input type="hidden" name="trash" value="1"/>}<button>Filtrer</button>
  <Link className="linkbtn" href={trash?'/admin/envois':'/admin/envois?trash=1'}>{trash?'← Envois actifs':'Corbeille'}</Link></form>
 {!trash&&<details className="card" open={q.new==='1'}><summary>+ Nouvel envoi</summary><form action={createShipment} className="formgrid">
  <small style={{gridColumn:'1/-1'}}>Le numéro de suivi est généré automatiquement (unique, non devinable) à la création.</small><select name="transport_mode">{Object.entries(MODES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
  <input name="origin_city" placeholder="Ville d'origine"/><select name="origin_country" aria-label="Pays d'origine"><option value="">Pays d'origine</option>{opts}</select>
  <input name="destination_city" placeholder="Ville de destination"/><select name="destination_country" aria-label="Pays de destination"><option value="">Pays de destination</option>{opts}</select>
  <button>Créer l'envoi</button></form></details>}
 <div className="tblwrap"><table className="tbl"><thead><tr><th>Numéro</th><th>Statut</th><th>Mode</th><th>Trajet</th><th>Mis à jour</th><th>Actions</th></tr></thead><tbody>
 {list?.map(x=><tr key={x.id}><td><Link href={`/admin/envois/${x.id}`}><strong>{x.tracking_number}</strong></Link>{!x.is_active&&<small> (clôturé)</small>}</td>
  <td><span className={`badge ${x.status==='Livré'?'ok':['Retardé','Incident',"En attente d'informations"].includes(x.status)?'w':''}`}>{x.status}</span></td>
  <td>{MODES[x.transport_mode]}</td><td>{x.origin_city||'—'} → {x.destination_city||'—'}</td><td><small>{f(x.updated_at)}</small></td>
  <td className="actions">{trash?<form action={restoreShipment}><input type="hidden" name="id" value={x.id}/><button>Restaurer</button></form>:<>
   <Link className="linkbtn" href={`/admin/envois/${x.id}`}>Modifier</Link>
   <form action={setActive}><input type="hidden" name="id" value={x.id}/><input type="hidden" name="value" value={String(!x.is_active)}/><button className="ghost">{x.is_active?'Clôturer':'Rouvrir'}</button></form>
   <form action={softDelete}><input type="hidden" name="id" value={x.id}/><ConfirmButton className="danger" msg={`Supprimer le dossier ${x.tracking_number} ? Il ira dans la corbeille.`}>Supprimer</ConfirmButton></form></>}</td></tr>)}
 </tbody></table>{!list?.length&&<p className="card">Aucun envoi.</p>}</div></main>}
