'use client'
import { useEffect, useRef, useState } from 'react'
import type * as Leaflet from 'leaflet'
import { STATUS_PROGRESS } from '@/lib/constants'
import 'leaflet/dist/leaflet.css'
export type Item={key:string;label:string;lat:number|null;lng:number|null;kind:'origin'|'dest'|'event'|'new';pub:boolean}
type Coord=[number,number]
const COL={origin:'#0b7a75',event:'#14213d',dest:'#b4491f',new:'#c9821a'}
const valid=(i:Item):i is Item&{lat:number;lng:number}=>i.lat!=null&&i.lng!=null&&Number.isFinite(i.lat)&&Number.isFinite(i.lng)
const distance=(a:Coord,b:Coord)=>{const rad=(v:number)=>v*Math.PI/180,dy=rad(b[0]-a[0]),dx=rad(b[1]-a[1]),s=Math.sin(dy/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(dx/2)**2;return 6371000*2*Math.atan2(Math.sqrt(s),Math.sqrt(1-s))}
const at=(line:Coord[],percent:number):Coord|null=>{
 if(!line.length)return null;if(line.length===1)return line[0]
 const lengths=line.slice(1).map((p,i)=>distance(line[i],p)),total=lengths.reduce((a,b)=>a+b,0);if(!total)return line[0]
 let left=total*percent/100
 for(let i=0;i<lengths.length;i++){if(left<=lengths[i]){const f=left/lengths[i];return [line[i][0]+(line[i+1][0]-line[i][0])*f,line[i][1]+(line[i+1][1]-line[i][1])*f]}left-=lengths[i]}
 return line[line.length-1]
}
// Le curseur déplace une position à enregistrer dans le formulaire « Ajouter »; il ne simule pas un suivi GPS.
export default function AdminMap({items,mode}:{items:Item[];mode:string}){
 const el=useRef<HTMLDivElement>(null),mapRef=useRef<Leaflet.Map|null>(null),leafletRef=useRef<typeof import('leaflet')|null>(null),routeRef=useRef<Coord[]>([]),progressPin=useRef<Leaflet.Marker|null>(null),active=useRef(items.find(i=>i.kind==='new')?.key??items[0]?.key??''),progressRef=useRef(0)
 const [selected,setSelected]=useState(active.current),[progress,setProgress]=useState(0),[routeNote,setRouteNote]=useState('Chargement de la carte…'),[routeReady,setRouteReady]=useState(false)
 active.current=selected;progressRef.current=progress
 const put=(k:string,lat:number,lng:number)=>{for(const [p,v] of [['lat',lat],['lng',lng]] as const){const i=document.getElementById(`${p}-${k}`) as HTMLInputElement|null;if(i){i.value=v.toFixed(6);i.dispatchEvent(new Event('input',{bubbles:true}))}}}
 const placeProgress=(percent:number,write=true)=>{const L=leafletRef.current,point=at(routeRef.current,percent),map=mapRef.current;if(!L||!point||!map)return
  const icon=L.divIcon({className:'pin',html:`<span style="background:${COL.new}"></span>`,iconSize:[18,18],iconAnchor:[9,9]})
  if(progressPin.current)progressPin.current.setLatLng(point);else progressPin.current=L.marker(point,{icon,title:'Position à enregistrer'}).addTo(map)
  if(write){put('new',point[0],point[1]);put('current',point[0],point[1])}
 }
 useEffect(()=>{
  if(!el.current)return
  const controller=new AbortController();let cancelled=false,removeStatusListeners=()=>{}
  routeRef.current=[];progressPin.current=null;setRouteReady(false);setRouteNote('Chargement de la carte…')
  const init=async()=>{try{
   const L=await import('leaflet');if(cancelled||!el.current)return;leafletRef.current=L
   const m=L.map(el.current,{scrollWheelZoom:false});mapRef.current=m
   const bounds:Leaflet.LatLngExpression[]=[],pins=new Map<string,Leaflet.Marker>()
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(m)
   const add=(it:Item,lat:number,lng:number)=>{
    const icon=L.divIcon({className:'pin',html:`<span style="background:${it.pub?COL[it.kind]:'#999'}"></span>`,iconSize:[18,18],iconAnchor:[9,9]})
    const mk=L.marker([lat,lng],{icon,draggable:true,title:it.label}).addTo(m)
    mk.on('click',()=>setSelected(it.key));mk.on('dragend',()=>{const p=mk.getLatLng();put(it.key,p.lat,p.lng)});pins.set(it.key,mk)
   }
   items.forEach(it=>{if(valid(it)){add(it,it.lat,it.lng);bounds.push([it.lat,it.lng])}})
   m.on('click',(e:Leaflet.LeafletMouseEvent)=>{const k=active.current,it=items.find(i=>i.key===k);if(!it)return
    const ex=pins.get(k);if(ex)ex.setLatLng(e.latlng);else add(it,e.latlng.lat,e.latlng.lng);put(k,e.latlng.lat,e.latlng.lng)})
   if(bounds.length)m.fitBounds(L.latLngBounds(bounds).pad(.3),{maxZoom:8});else m.setView([20,0],2)
   const origin=items.find(i=>i.kind==='origin'&&valid(i)) as (Item&{lat:number;lng:number})|undefined
   const destination=items.find(i=>i.kind==='dest'&&valid(i)) as (Item&{lat:number;lng:number})|undefined
   const start=origin
   const statusSelects=['shipment-status','event-status'].map(id=>document.getElementById(id) as HTMLSelectElement|null).filter((e):e is HTMLSelectElement=>!!e)
   const onStatusChange=(event:Event)=>{const select=event.currentTarget as HTMLSelectElement,percent=STATUS_PROGRESS[select.value as keyof typeof STATUS_PROGRESS]
    if(percent==null)return;setProgress(percent);progressRef.current=percent;placeProgress(percent,true)}
   statusSelects.forEach(select=>select.addEventListener('change',onStatusChange));removeStatusListeners=()=>statusSelects.forEach(select=>select.removeEventListener('change',onStatusChange))
   const setInitialProgress=()=>{const select=document.getElementById('shipment-status') as HTMLSelectElement|null,percent=select?STATUS_PROGRESS[select.value as keyof typeof STATUS_PROGRESS]:0
    setProgress(percent??0);progressRef.current=percent??0;placeProgress(percent??0,false)}
   if(start&&destination){
    if(mode==='road'||mode==='sea'){
     const maritime=mode==='sea'
     setRouteNote(maritime?'Calcul du trajet maritime…':'Calcul du trajet routier…')
     const base=process.env.NEXT_PUBLIC_OSRM_URL||'https://router.project-osrm.org',coords=`${start.lng},${start.lat};${destination.lng},${destination.lat}`
     let routeTimedOut=false;const timeoutId=window.setTimeout(()=>{routeTimedOut=true;controller.abort()},15000)
     const request=maritime
      ?fetch('/api/sea-route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({points:[{lat:start.lat,lng:start.lng},{lat:destination.lat,lng:destination.lng}]}),signal:controller.signal})
      :fetch(`${base.replace(/\/$/,'')}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`,{signal:controller.signal})
     request
      .then(async res=>{if(!res.ok)throw new Error('route indisponible');return res.json()})
      .then(data=>{const route=maritime?data:data.routes?.[0],coordinates=maritime?route?.coordinates:route?.geometry?.coordinates
       if(cancelled||(!maritime&&data.code!=='Ok')||!coordinates?.length)throw new Error('route introuvable')
       routeRef.current=coordinates.map(([lng,lat]:[number,number]):Coord=>[lat,lng]);setRouteReady(true)
       L.polyline(routeRef.current,{color:COL.origin,weight:5,opacity:.85}).addTo(m);m.fitBounds(L.latLngBounds(routeRef.current).pad(.15),{maxZoom:9})
       const km=Number.isFinite(route.distance)?(route.distance/1000).toLocaleString('fr-FR',{maximumFractionDigits:1}):null
       setRouteNote(maritime?'':`Trajet routier OpenStreetMap · ${km} km · le statut place le point automatiquement.`);setInitialProgress()
      }).catch(error=>{if(!cancelled&&(error.name!=='AbortError'||routeTimedOut)&&!maritime){
       routeRef.current=[[start.lat,start.lng],[destination.lat,destination.lng]];setRouteReady(true)
       L.polyline(routeRef.current,{color:'#888',weight:3,dashArray:'6 8'}).addTo(m)
       setRouteNote('Le calcul des routes a échoué : le curseur reste utilisable sur une ligne directe indicative.')
       setInitialProgress()
      }else if(!cancelled&&maritime&&(error.name!=='AbortError'||routeTimedOut))setRouteNote('Route maritime introuvable pour ces lieux; vérifiez leurs coordonnées.')}).finally(()=>window.clearTimeout(timeoutId))
    }else{
     routeRef.current=[[start.lat,start.lng],[destination.lat,destination.lng]];setRouteReady(true)
     L.polyline(routeRef.current,{color:'#888',weight:3,dashArray:'6 8'}).addTo(m)
     setRouteNote('Trajet direct indicatif pour ce mode. Le statut place le point automatiquement; le curseur reste ajustable.');setInitialProgress()
    }
   }else setRouteNote('Renseignez les coordonnées du départ et de la destination pour déplacer le point.')
  }catch{if(!cancelled)setRouteNote('Impossible de charger la carte. Actualisez la page; si le problème persiste, vérifiez Leaflet et les erreurs Next.js.')}}
  void init()
  return()=>{cancelled=true;controller.abort();removeStatusListeners();mapRef.current?.remove();mapRef.current=null;leafletRef.current=null;routeRef.current=[];progressPin.current=null}
 },[items,mode])
 const move=(value:number)=>{setProgress(value);progressRef.current=value;placeProgress(value)}
 return <div><label><small>Point à placer : choisissez-le, puis cliquez sur la carte (ou glissez un point existant)</small>
  <select value={selected} onChange={e=>setSelected(e.target.value)}>{items.map(i=><option key={i.key} value={i.key}>{i.label}{i.lat==null?' — à placer':''}{!i.pub?' — masqué au client':''}</option>)}</select></label>
  <div ref={el} className="map" role="application" aria-label="Carte d’édition des étapes"/>
  <label className="progress-control"><small>Faire avancer le point de départ vers la destination : {progress} %</small><input type="range" min="0" max="100" step="1" value={progress} disabled={!routeReady} onChange={e=>move(Number(e.target.value))}/></label>
  <small className="route-note" aria-live="polite">{routeNote}</small>
  <small>Le point jaune correspond à la position à enregistrer dans le formulaire « Ajouter ». Vert : origine · bleu : étapes · orange : destination · gris : masqué au client.</small></div>
}
