import { NextResponse } from 'next/server'
import { sb } from '@/lib/supabase/server'
const COLS=['tracking_number','transport_mode','status','origin_city','origin_country','destination_city','destination_country','is_active','created_at','updated_at']
// Neutralise l'injection de formules Excel (=, +, -, @) et échappe le CSV
const esc=(v:unknown)=>{let t=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return /[;"\n\r]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}
export async function GET(){
 const s=await sb();const {data:{user}}=await s.auth.getUser();const {data:ok}=await s.rpc('is_admin')
 if(!user||!ok)return new NextResponse('Non autorisé',{status:401})
 const {data,error}=await s.from('shipments').select(COLS.join(',')).is('deleted_at',null).order('created_at',{ascending:false}).limit(10000)
 if(error)return new NextResponse('Erreur serveur',{status:500})
 const rows=(data??[]) as unknown as Record<string,unknown>[]
 const csv='\uFEFF'+[COLS.join(';'),...rows.map(r=>COLS.map(c=>esc(r[c])).join(';'))].join('\r\n')
 return new NextResponse(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="envois-${new Date().toISOString().slice(0,10)}.csv"`,'Cache-Control':'no-store'}})}
