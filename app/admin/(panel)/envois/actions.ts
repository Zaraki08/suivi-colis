'use server'
import { geocode } from '@/lib/geocode'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { sb } from '@/lib/supabase/server'
import { ST } from '@/lib/constants'
async function guard(){const s=await sb();const {data:{user}}=await s.auth.getUser();const {data:ok}=await s.rpc('is_admin');if(!user||!ok)redirect('/admin/login');return {s,user}}
const txt=(n:number)=>z.string().trim().max(n)
const nul=(n:number)=>txt(n).transform(v=>v||null)
const cc=z.string().regex(/^([A-Z]{2})?$/).transform(v=>v||null)
const num=(a:number,b:number)=>z.string().transform(v=>v.trim()===''?null:Number(v)).pipe(z.number().min(a).max(b).nullable())
const id=z.string().uuid()
const ship=z.object({tracking_number:z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{6,32}$/),transport_mode:z.enum(['air','sea','road','postal','other']),status:z.enum(ST),
 origin_city:nul(80),origin_country:cc,origin_lat:num(-90,90),origin_lng:num(-180,180),destination_city:nul(80),destination_country:cc,destination_lat:num(-90,90),destination_lng:num(-180,180),internal_notes:nul(2000)})
const evt=z.object({title:txt(120).min(1),description:nul(1000),occurred_at:z.string().min(1),city:nul(80),country:cc,latitude:num(-90,90),longitude:num(-180,180)})
const when=(v:string)=>{const d=new Date(v+'Z');return isNaN(+d)?null:d.toISOString()}
const geoShip=async(d:any)=>{const [o,t]=await Promise.all([d.origin_lat==null||d.origin_lng==null?geocode(d.origin_city,d.origin_country):null,d.destination_lat==null||d.destination_lng==null?geocode(d.destination_city,d.destination_country):null])
 return {...d,...(o&&{origin_lat:o.lat,origin_lng:o.lng}),...(t&&{destination_lat:t.lat,destination_lng:t.lng})}} // ne remplit que les coordonnées vides
const geoEvt=async(d:any)=>{if(d.latitude!=null&&d.longitude!=null)return d;const g=await geocode(d.city,d.country);return g?{...d,latitude:g.lat,longitude:g.lng}:d}
const back=(p:string,code='1')=>redirect(`${p}?err=${code}`)

export async function createShipment(fd:FormData){const {s}=await guard()
 const p=ship.omit({tracking_number:true}).partial().safeParse(Object.fromEntries(fd)) // le numéro est toujours généré par la base
 if(!p.success||!p.data.transport_mode){console.error('createShipment : champs invalides',p.success?'mode manquant':p.error.issues);back('/admin/envois','val')}
 const {data,error}=await s.from('shipments').insert(await geoShip(p.data!)).select('id').single()
 if(error||!data){console.error('createShipment : base de données',error?.code,error?.message);back('/admin/envois',error?.code==='23502'?'migr':'1')}
 revalidatePath('/admin/envois');redirect(`/admin/envois/${data!.id}?created=1`)}
export async function updateShipment(fd:FormData){const {s,user}=await guard();const i=id.safeParse(fd.get('id'));if(!i.success)redirect('/admin/envois')
 const form=ship.omit({tracking_number:true}).extend({current_city:nul(80),current_country:cc,current_lat:num(-90,90),current_lng:num(-180,180)})
 const p=form.safeParse(Object.fromEntries(fd));const to=`/admin/envois/${i.data}`;if(!p.success)back(to)
 const {current_city,current_country,current_lat,current_lng,...shipment}=p.data!
 const {data:before}=await s.from('shipments').select('status').eq('id',i.data).maybeSingle();if(!before)return back(to)
 const hasLocation=!!current_city||current_lat!=null||current_lng!=null
 if((current_lat==null)!==(current_lng==null)||((shipment.status!==before.status)&&!hasLocation))back(to,'loc')
 let eventId:string|undefined
 if(hasLocation){const point=current_lat!=null&&current_lng!=null?{lat:current_lat,lng:current_lng}:await geocode(current_city,current_country)
  if(!point)back(to,'loc')
  const {data:event,error:eventError}=await s.from('tracking_events').insert({shipment_id:i.data,title:shipment.status,description:'Statut et position mis à jour',occurred_at:new Date().toISOString(),city:current_city,country:current_country,latitude:point!.lat,longitude:point!.lng,is_public:true,created_by:user.id}).select('id').single()
  if(eventError||!event){console.error('position de suivi :',eventError?.code,eventError?.message);back(to,'1')}eventId=event!.id
 }
 const {error}=await s.from('shipments').update({...await geoShip(shipment),updated_at:new Date().toISOString()}).eq('id',i.data)
 if(error){if(eventId)await s.from('tracking_events').delete().eq('id',eventId);console.error('base de données :',error.code,error.message);back(to)}
 revalidatePath('/admin/envois');revalidatePath(to);redirect(to+'?ok=1')}
export async function setActive(fd:FormData){const {s}=await guard()
 await s.from('shipments').update({is_active:fd.get('value')==='true',updated_at:new Date().toISOString()}).eq('id',id.parse(fd.get('id')));revalidatePath('/admin/envois')}
export async function softDelete(fd:FormData){const {s,user}=await guard()
 await s.from('shipments').update({deleted_at:new Date().toISOString(),deleted_by:user.id}).eq('id',id.parse(fd.get('id')));revalidatePath('/admin/envois');redirect('/admin/envois')}
export async function restoreShipment(fd:FormData){const {s}=await guard()
 await s.from('shipments').update({deleted_at:null,deleted_by:null}).eq('id',id.parse(fd.get('id')));revalidatePath('/admin/envois')}
export async function addEvent(fd:FormData){const {s,user}=await guard();const sid=id.parse(fd.get('shipment_id'));const to=`/admin/envois/${sid}`
 const p=evt.safeParse(Object.fromEntries(fd));const t=p.success?when(p.data.occurred_at):null;if(!p.success||!t)back(to)
 const {error}=await s.from('tracking_events').insert({...await geoEvt(p.data!),occurred_at:t,shipment_id:sid,is_public:fd.get('is_public')==='on',created_by:user.id});if(error){console.error('base de données :',error.code,error.message);back(to)}
 const st=z.enum(ST).safeParse(fd.get('status'));if(st.success)await s.from('shipments').update({status:st.data,updated_at:new Date().toISOString()}).eq('id',sid)
 revalidatePath(to);redirect(to+'?ok=1')}
export async function updateEvent(fd:FormData){const {s,user}=await guard();const eid=id.parse(fd.get('id'));const to=`/admin/envois/${id.parse(fd.get('shipment_id'))}`
 const p=evt.safeParse(Object.fromEntries(fd));const t=p.success?when(p.data.occurred_at):null;if(!p.success||!t)back(to)
 const {error}=await s.from('tracking_events').update({...await geoEvt(p.data!),occurred_at:t,is_public:fd.get('is_public')==='on',updated_by:user.id,updated_at:new Date().toISOString()}).eq('id',eid);if(error){console.error('base de données :',error.code,error.message);back(to)}
 revalidatePath(to);redirect(to+'?ok=1')}
export async function deleteEvent(fd:FormData){const {s}=await guard();const to=`/admin/envois/${id.parse(fd.get('shipment_id'))}`
 await s.from('tracking_events').delete().eq('id',id.parse(fd.get('id')));revalidatePath(to);redirect(to)}
