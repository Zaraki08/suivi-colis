import { cookies } from 'next/headers'
import NavLink from '@/components/NavLink'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
async function logout(){'use server';const s=await sb();await s.auth.signOut();(await cookies()).set('last_seen','',{path:'/admin',maxAge:0});redirect('/admin/login')}
export default function Panel({children}:{children:React.ReactNode}){
 return <div className="shell"><aside><div className="brand"><span aria-hidden>◆</span>Suivi colis</div>
  <nav aria-label="Administration"><NavLink href="/admin">Tableau de bord</NavLink><NavLink href="/admin/envois">Envois</NavLink><NavLink href="/admin/audit">Journal d’audit</NavLink></nav>
  <form action={logout}><button>Se déconnecter</button></form></aside>{children}</div>}
