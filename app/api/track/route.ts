import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
const hits=new Map<string,number[]>() // à remplacer par Upstash/Redis en production
export async function POST(req:Request){
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]??'x';const now=Date.now()
 const h=(hits.get(ip)??[]).filter(t=>now-t<60000);if(h.length>=10)return NextResponse.json({error:'Trop de recherches. Réessayez dans une minute.'},{status:429})
 hits.set(ip,[...h,now])
 const p=z.object({number:z.string().trim().min(6).max(32).regex(/^[A-Za-z0-9-]+$/)}).safeParse(await req.json().catch(()=>null))
 if(!p.success)return NextResponse.json({error:'Numéro invalide. Vérifiez-le ou contactez le service.'},{status:400})
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
 if(!url||!key)return NextResponse.json({error:'Le suivi est momentanément indisponible : la connexion à la base de données n’est pas configurée.'},{status:503})
 const s=createClient(url,key)
 const {data,error}=await s.rpc('get_public_tracking',{p_number:p.data.number})
 if(error){console.error('Recherche de suivi Supabase :',error.code,error.message);return NextResponse.json({error:error.code==='PGRST202'?'La base n’est pas initialisée pour le suivi. Exécutez supabase/schema.sql dans Supabase.':'Service momentanément indisponible. Vérifiez la configuration Supabase.'},{status:502})}
 if(!data)return NextResponse.json({error:'Numéro inconnu. Vérifiez-le ou contactez le service.'},{status:404})
 return NextResponse.json(data,{headers:{'Cache-Control':'no-store'}})}
