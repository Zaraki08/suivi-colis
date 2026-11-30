'use client'
import { useEffect, useRef, useState } from 'react'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
export type Pt={lat:number;lng:number;label:string;kind:'origin'|'dest'|'event'}
const COL={origin:'#0b7a75',event:'#14213d',dest:'#b4491f'}
// Affiche uniquement des lieux ENREGISTRÉS : aucune position GPS n'est simulée.
export default function TrackMap({points,mode}:{points:Pt[];mode:string}){
 const el=useRef<HTMLDivElement>(null)
 const [routeNote,setRouteNote]=useState('')
 useEffect(()=>{
  const pts=points.filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180)
  if(!el.current||!pts.length){setRouteNote('Aucun point géographique enregistré.');return}
  let map:L.Map|undefined
  const controller=new AbortController()
  try{
   const calm=window.matchMedia('(prefers-reduced-motion: reduce)').matches
   map=L.map(el.current,{scrollWheelZoom:false,zoomAnimation:!calm,fadeAnimation:!calm,markerZoomAnimation:!calm})
   map.attributionControl.setPrefix(false)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map)
   const done=pts.filter(p=>p.kind!=='dest'),dest=pts.find(p=>p.kind==='dest'),ll=(p:Pt):[number,number]=>[p.lat,p.lng]
   if((mode==='road'||mode==='sea')&&pts.length>=2){
    const maritime=mode==='sea'
    setRouteNote(maritime?'Calcul de l’itinéraire maritime…':'Calcul de l’itinéraire routier…')
    const base=process.env.NEXT_PUBLIC_OSRM_URL||'https://router.project-osrm.org'
    const request=maritime
     ?fetch('/api/sea-route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({points:pts.map(({lat,lng})=>({lat,lng}))}),signal:controller.signal})
     :fetch(`${base.replace(/\/$/,'')}/route/v1/driving/${pts.map(p=>`${p.lng},${p.lat}`).join(';')}?overview=full&geometries=geojson&steps=false`,{signal:controller.signal})
    request
     .then(async res=>{if(!res.ok)throw new Error('service indisponible');return res.json()})
     .then(data=>{const route=maritime?data:data.routes?.[0],coordinates=maritime?route?.coordinates:route?.geometry?.coordinates
      if((!maritime&&data.code!=='Ok')||!coordinates?.length)throw new Error('route introuvable')
      const line=coordinates.map(([lng,lat]:[number,number]):[number,number]=>[lat,lng])
      L.polyline(line,{color:COL.origin,weight:5,opacity:.85}).addTo(map!)
      map!.fitBounds(L.latLngBounds(line).pad(.12),{maxZoom:10})
      const km=Number.isFinite(route.distance)?(route.distance/1000).toLocaleString('fr-FR',{maximumFractionDigits:1}):null
      if(maritime)setRouteNote('')
      else{const mins=Math.round(route.duration/60),time=mins>=60?`${Math.floor(mins/60)} h ${mins%60} min`:`${mins} min`
       setRouteNote(`Itinéraire routier OpenStreetMap · ${km} km · durée estimée ${time} · hors trafic en temps réel`)}
     }).catch(error=>{if(error.name!=='AbortError')setRouteNote(maritime?'Route maritime introuvable pour ces lieux; vérifiez leurs coordonnées.':'Itinéraire routier indisponible; seuls les lieux enregistrés sont affichés.')})
   }else if(mode==='road'||mode==='sea')setRouteNote(mode==='sea'?'Ajoutez au moins deux lieux avec coordonnées pour calculer l’itinéraire maritime.':'Ajoutez au moins deux lieux avec coordonnées pour calculer l’itinéraire routier.')
   else{
    if(done.length>1)L.polyline(done.map(ll),{color:COL.origin,weight:3}).addTo(map)
    if(dest&&done.length)L.polyline([ll(done[done.length-1]),ll(dest)],{color:'#888',weight:2,dashArray:'6 8'}).addTo(map)
    setRouteNote('Ligne directe indicative; aucun itinéraire réel n’est calculé pour ce mode.')
   }
   pts.forEach(p=>{const last=p===done[done.length-1]&&p.kind==='event'
    const d=document.createElement('div');d.textContent=(last?'Dernier lieu enregistré : ':'')+p.label
    L.circleMarker(ll(p),{radius:last?10:p.kind==='event'?6:8,color:'#fff',weight:2,fillColor:COL[p.kind],fillOpacity:1}).bindPopup(d).addTo(map!)})
   map.fitBounds(L.latLngBounds(pts.map(ll)).pad(.3),{maxZoom:8})
  }catch{setRouteNote('Carte indisponible. Actualisez la page ou vérifiez le chargement des ressources cartographiques.')}
  return()=>{controller.abort();map?.remove()}
 },[points,mode])
 return <div className="track-map-shell"><div ref={el} className="map" role="img" aria-label="Carte des lieux enregistrés"/><small className="route-note" aria-live="polite">{routeNote}</small></div>
}
