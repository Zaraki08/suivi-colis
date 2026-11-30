import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
const prod=process.env.NODE_ENV==='production'
type C={name:string;value:string;options:any}[]
const opt=(o:any)=>({...o,httpOnly:true,secure:prod,sameSite:'lax' as const})
export async function middleware(req: NextRequest){
 if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) // .env.local absent : la page de connexion l'explique
  return req.nextUrl.pathname==='/admin/login'?NextResponse.next():NextResponse.redirect(new URL('/admin/login',req.url))
 let res=NextResponse.next({request:req})
 const s=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{cookies:{
  getAll:()=>req.cookies.getAll(),
  setAll:(l:C)=>{ // le jeton rafraîchi doit aussi être visible des pages (sinon elles lisent l'ancien jeton et déconnectent)
   l.forEach(({name,value})=>req.cookies.set(name,value))
   res=NextResponse.next({request:req})
   l.forEach(({name,value,options})=>res.cookies.set(name,value,opt(options)))}}})
 const {data:{user}}=await s.auth.getUser() // valide le jeton côté serveur
 const login=req.nextUrl.pathname==='/admin/login'
 const m=Number(process.env.IDLE_MINUTES);const idle=(m>0?m:30)*60000
 const last=Number(req.cookies.get('last_seen')?.value||0)
 const since=Date.parse(user?.last_sign_in_at??'')||0 // un cookie antérieur à la connexion actuelle (ancienne session) est ignoré
 const expired=!!user&&last>0&&last>=since&&Date.now()-last>idle
 if(expired)await s.auth.signOut()
 if((!user||expired)&&!login){
  const r=NextResponse.redirect(new URL('/admin/login',req.url))
  res.cookies.getAll().forEach(c=>r.cookies.set(c)) // transmet la suppression des cookies de session
  r.cookies.set('last_seen','',{path:'/admin',maxAge:0}) // même chemin que le cookie d'origine, sinon il n'est pas supprimé
  return r}
 if(!user&&req.cookies.has('last_seen'))res.cookies.set('last_seen','',{path:'/admin',maxAge:0})
 if(user&&!expired)res.cookies.set('last_seen',String(Date.now()),{httpOnly:true,secure:prod,sameSite:'lax',path:'/admin'})
 return res}
export const config={matcher:['/admin/:path*']}
