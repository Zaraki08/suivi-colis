// Retrouve des coordonnées à partir d'une ville (service Nominatim / OpenStreetMap, appelé côté serveur uniquement).
// Politique d'usage : faible volume, identifiant d'application. En production, prévoir un géocodeur sous contrat.
export async function geocode(place?:string|null,country?:string|null):Promise<{lat:number;lng:number}|null>{
 const q=(place??'').trim().slice(0,120);if(!q)return null
 const u=new URL('https://nominatim.openstreetmap.org/search')
 u.searchParams.set('format','jsonv2');u.searchParams.set('limit','1');u.searchParams.set('q',q)
 if(country&&/^[A-Za-z]{2}$/.test(country))u.searchParams.set('countrycodes',country.toLowerCase())
 try{
  const r=await fetch(u,{headers:{'User-Agent':process.env.GEOCODER_USER_AGENT||'suivi-colis/1.0','Accept-Language':'fr'},signal:AbortSignal.timeout(4000),cache:'no-store'})
  if(!r.ok)return null
  const x=(await r.json())?.[0],lat=Number(x?.lat),lng=Number(x?.lon)
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null
 }catch{return null} // échec réseau : l'envoi est enregistré quand même, sans coordonnées
}
