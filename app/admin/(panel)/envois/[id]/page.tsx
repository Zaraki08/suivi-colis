import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
import { ST, MODES } from '@/lib/constants'
import ConfirmButton from '@/components/ConfirmButton'
import AdminMap, { type Item } from '@/components/AdminMap'
import { updateShipment, addEvent, updateEvent, deleteEvent } from '../actions'
const L=({t,children}:{t:string;children:React.ReactNode})=><label><small>{t}</small>{children}</label>
export default async function Detail({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{err?:string;ok?:string;created?:string}>}){
 const {id}=await params;const q=await searchParams;const s=await sb();const {data:ok}=await s.rpc('is_admin');if(!ok)redirect('/admin/login')
 if(!/^[0-9a-f-]{36}$/i.test(id))notFound()
 const {data:x}=await s.from('shipments').select('*').eq('id',id).maybeSingle();if(!x)notFound()
 const [{data:ev},{data:pays}]=await Promise.all([s.from('tracking_events').select('*').eq('shipment_id',id).order('occurred_at',{ascending:false}),s.from('countries').select('code,name_fr').order('name_fr')])
 const opts=pays?.map(p=><option key={p.code} value={p.code}>{p.name_fr}</option>);const dt=(d:string)=>new Date(d).toISOString().slice(0,16)
 const n=(v:any)=>v==null?null:Number(v)
 const items:Item[]=[{key:'origin',label:'Origine'+(x.origin_city?` — ${x.origin_city}`:''),lat:n(x.origin_lat),lng:n(x.origin_lng),kind:'origin',pub:true},
  ...[...(ev??[])].reverse().map(e=>({key:e.id as string,label:`${e.title}${e.city?` — ${e.city}`:''}`,lat:n(e.latitude),lng:n(e.longitude),kind:'event' as const,pub:!!e.is_public})),
  {key:'dest',label:'Destination'+(x.destination_city?` — ${x.destination_city}`:''),lat:n(x.destination_lat),lng:n(x.destination_lng),kind:'dest',pub:true},
  {key:'new',label:'Nouvel événement (formulaire « Ajouter »)',lat:null,lng:null,kind:'new',pub:true}]
 const Ev=({e}:{e?:any})=><>
  <L t="Libellé"><input name="title" defaultValue={e?.title} required maxLength={120}/></L><L t="Date/heure (UTC)"><input type="datetime-local" name="occurred_at" defaultValue={e?dt(e.occurred_at):''} required/></L>
  <L t="Ville / lieu"><input name="city" defaultValue={e?.city??''}/></L><L t="Pays"><select name="country" defaultValue={e?.country??''}><option value="">—</option>{opts}</select></L>
  <L t="Latitude"><input id={`lat-${e?.id??'new'}`} name="latitude" inputMode="decimal" defaultValue={e?.latitude??''}/></L><L t="Longitude"><input id={`lng-${e?.id??'new'}`} name="longitude" inputMode="decimal" defaultValue={e?.longitude??''}/></L>
  <L t="Description publique"><input name="description" defaultValue={e?.description??''} maxLength={1000}/></L>
  <label className="chk"><input type="checkbox" name="is_public" defaultChecked={e?e.is_public:true}/> Visible par le client</label></>
 return <main><p className="row"><Link href="/admin/envois">← Retour aux envois</Link><a href={`/?n=${encodeURIComponent(x.tracking_number)}`} target="_blank" rel="noopener noreferrer">Voir ce que voit le client ↗</a></p><header className="head"><h1>{x.tracking_number}</h1><p className="lede">{x.status}{!x.is_active&&' · clôturé'}{x.deleted_at&&' · dans la corbeille'}</p></header>
 {q.err&&<p className="err" role="alert">{q.err==='loc'?'Pour déplacer le point, indiquez la ville actuelle ou ses deux coordonnées. Vérifiez aussi la géolocalisation de la ville et la paire latitude/longitude.':'Enregistrement refusé : vérifiez les champs (latitude entre -90 et 90, longitude entre -180 et 180, textes pas trop longs).'}</p>}{q.created&&<p className="okmsg" role="status">Envoi créé. Communiquez ce numéro au client : <strong>{x.tracking_number}</strong></p>}{q.ok&&<p className="okmsg" role="status">Modifications enregistrées.</p>}
 <section className="card"><h2>Carte : placer les étapes</h2><p><small>Faites glisser le curseur jaune vers la destination, puis enregistrez cette position en cliquant sur « Ajouter » avec le statut correspondant.</small></p><AdminMap items={items} mode={x.transport_mode}/></section>
 <section className="card"><h2>Informations de l'envoi</h2><p><small>Latitude / longitude vides : elles sont retrouvées automatiquement à partir de la ville et du pays à l'enregistrement (pour la carte du client).</small></p><form action={updateShipment} className="formgrid"><input type="hidden" name="id" value={x.id}/>
  <L t="N° de suivi (généré, non modifiable)"><input value={x.tracking_number} readOnly/></L>
  <L t="Mode"><select name="transport_mode" defaultValue={x.transport_mode}>{Object.entries(MODES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></L>
  <L t="Statut"><select id="shipment-status" name="status" defaultValue={x.status}>{ST.map(t=><option key={t}>{t}</option>)}</select></L>
  <small style={{gridColumn:'1/-1'}}>Le choix du statut place automatiquement le point sur l’itinéraire. Ajustez le curseur si besoin, puis cliquez sur « Enregistrer » pour sauvegarder le statut et sa position.</small>
  <L t="Lieu actuel — ville"><input name="current_city" placeholder="Ex. Lyon"/></L><L t="Lieu actuel — pays"><select name="current_country" defaultValue=""><option value="">—</option>{opts}</select></L>
  <L t="Latitude actuelle"><input id="lat-current" name="current_lat" inputMode="decimal" placeholder="Remplie par le curseur"/></L><L t="Longitude actuelle"><input id="lng-current" name="current_lng" inputMode="decimal" placeholder="Remplie par le curseur"/></L>
  <L t="Ville d'origine"><input name="origin_city" defaultValue={x.origin_city??''}/></L><L t="Pays d'origine"><select name="origin_country" defaultValue={x.origin_country??''}><option value="">—</option>{opts}</select></L>
  <L t="Lat. origine"><input id="lat-origin" name="origin_lat" defaultValue={x.origin_lat??''}/></L><L t="Long. origine"><input id="lng-origin" name="origin_lng" defaultValue={x.origin_lng??''}/></L>
  <L t="Ville de destination"><input name="destination_city" defaultValue={x.destination_city??''}/></L><L t="Pays de destination"><select name="destination_country" defaultValue={x.destination_country??''}><option value="">—</option>{opts}</select></L>
  <L t="Lat. destination"><input id="lat-dest" name="destination_lat" defaultValue={x.destination_lat??''}/></L><L t="Long. destination"><input id="lng-dest" name="destination_lng" defaultValue={x.destination_lng??''}/></L>
  <L t="Notes internes (jamais visibles du client)"><textarea name="internal_notes" rows={3} defaultValue={x.internal_notes??''}/></L><button>Enregistrer</button></form></section>
 <section className="card"><h2>Ajouter une étape détaillée (facultatif)</h2><p><small>Utilisez cette section pour ajouter un message visible par le client, par exemple un contrôle douanier. Choisir le statut place aussi automatiquement le point; le curseur jaune reste ajustable. Cliquez sur « Ajouter » pour publier l’étape.</small></p><form action={addEvent} className="formgrid"><input type="hidden" name="shipment_id" value={x.id}/><Ev/>
  <L t="Nouveau statut de l'envoi"><select id="event-status" name="status" defaultValue={x.status}>{ST.map(t=><option key={t}>{t}</option>)}</select></L><button>Ajouter</button></form></section>
 <section><h2>Étapes enregistrées ({ev?.length??0})</h2>{ev?.map(e=><div className="card" key={e.id}><form action={updateEvent} className="formgrid"><input type="hidden" name="id" value={e.id}/><input type="hidden" name="shipment_id" value={x.id}/><Ev e={e}/><button>Enregistrer l’étape</button></form>
  <form action={deleteEvent}><input type="hidden" name="id" value={e.id}/><input type="hidden" name="shipment_id" value={x.id}/><ConfirmButton className="danger" msg="Supprimer définitivement cet événement ?">Supprimer l'événement</ConfirmButton></form></div>)}
 {!ev?.length&&<p className="card">Aucun événement.</p>}</section></main>}
