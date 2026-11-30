'use client'
import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { MODES } from '@/lib/constants'
import type { Pt } from '@/components/TrackMap'
const TrackMap=dynamic(()=>import('@/components/TrackMap'),{ssr:false,loading:()=><p className="note">Chargement de la carte…</p>})
type Ev={title:string;description?:string;occurred_at:string;place?:string;lat?:number|null;lng?:number|null}
export default function Home(){
 const [n,setN]=useState('');const [load,setLoad]=useState(false);const [err,setErr]=useState('');const [r,setR]=useState<any>(null)
 async function run(num:string){setLoad(true);setErr('');setR(null)
  try{const res=await fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({number:num})});const d=await res.json();res.ok?setR(d):setErr(d.error)}
  catch{setErr('Connexion impossible. Réessayez.')}setLoad(false)}
 function go(e:React.FormEvent){e.preventDefault();run(n)}
 useEffect(()=>{const q=new URLSearchParams(window.location.search).get('n');if(q){setN(q);run(q)}},[]) // lien « Voir ce que voit le client »
 const f=(d:string)=>new Date(d).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'})
 const pts:Pt[]=useMemo(()=>{if(!r)return []
  const o=r.origin_point,t=r.destination_point
  return [...(o?[{lat:Number(o[0]),lng:Number(o[1]),label:'Origine : '+r.origin,kind:'origin' as const}]:[]),
   ...r.events.filter((e:Ev)=>e.lat!=null&&e.lng!=null).map((e:Ev)=>({lat:Number(e.lat),lng:Number(e.lng),label:e.place||'Lieu d’étape',kind:'event' as const})),
   ...(t?[{lat:Number(t[0]),lng:Number(t[1]),label:'Destination prévue : '+r.destination,kind:'dest' as const}]:[])]},[r])
 return <main><h1>Où est votre colis ?</h1><p>Saisissez votre numéro de suivi. Aucun compte requis.</p>
 <form onSubmit={go} className="row" aria-busy={load}><input aria-label="Numéro de suivi" value={n} onChange={e=>setN(e.target.value)} placeholder="Ex. CM-2026-K7P4-QX9R" required maxLength={32} autoFocus/><button disabled={load}>{load?'Recherche…':'Suivre mon colis'}</button></form>
 {err&&<p className="err" role="alert">{err}</p>}
 {r&&<><div className="card"><div className="status">{r.status}</div><div>N° {r.tracking_number} · {MODES[r.transport_mode]??r.transport_mode}</div>
 <small>{r.origin} vers {r.destination} — mis à jour le {f(r.updated_at)}</small></div>
 {pts.length>0?<TrackMap points={pts} mode={r.transport_mode}/>:<p className="note">Aucun lieu n’est encore enregistré pour cet envoi. Le statut et la chronologie restent consultables ci-dessous.</p>}
 {r.events.length>0&&<ol className="t">{r.events.map((e:Ev,i:number)=><li key={i}><strong>{e.title}</strong><br/><small>{f(e.occurred_at)}{e.place?` — ${e.place}`:''}</small>{e.description&&<p>{e.description}</p>}</li>)}</ol>}
 {!r.events.length&&<p>Aucun événement publié pour le moment.</p>}</>}</main>}
