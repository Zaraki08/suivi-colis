import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase/server'
const MSG:Record<string,string>={
 cred:'E-mail ou mot de passe incorrect.',
 conf:'Adresse e-mail non confirmée : dans Supabase (Authentication > Users), confirmez cet utilisateur.',
 admin:'Connexion réussie, mais ce compte n’a pas de profil administrateur actif (table admin_profiles).',
 rate:'Trop de tentatives. Réessayez dans quelques minutes.',
 net:'Connexion à Supabase impossible : vérifiez l’URL et la clé dans .env.local, puis relancez le site.'}
async function login(fd:FormData){'use server'
 const email=String(fd.get('email')??'').trim(),password=String(fd.get('password')??'')
 if(!email||!password)redirect('/admin/login?e=cred')
 const s=await sb();const {error}=await s.auth.signInWithPassword({email,password})
 if(error){console.error('login :',error.status,error.code,error.message)
  const c=error.code==='email_not_confirmed'?'conf':error.status===429?'rate':(error.code==='invalid_credentials'||error.status===400)?'cred':'net'
  redirect('/admin/login?e='+c)}
 const {data:ok,error:e2}=await s.rpc('is_admin');if(e2)console.error('login is_admin :',e2.code,e2.message)
 if(!ok){await s.auth.signOut();redirect('/admin/login?e=admin')}
 (await cookies()).set('last_seen',String(Date.now()),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/admin'}) // repart de zéro à chaque connexion
 redirect('/admin')}
export default async function P({searchParams}:{searchParams:Promise<{e?:string}>}){const q=await searchParams
 if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  return <main><h1>Configuration manquante</h1><p className="err" role="alert">Le fichier <code>.env.local</code> est absent ou incomplet. Copiez <code>.env.example</code> en <code>.env.local</code>, renseignez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY, puis relancez <code>npm run dev</code>.</p></main>
 const s=await sb();const {data:ok}=await s.rpc('is_admin');if(ok)redirect('/admin')
 return <main><h1>Espace équipe</h1><form action={login} className="card"><label>E-mail<input name="email" type="email" required autoComplete="username"/></label><br/><br/>
 <label>Mot de passe<input name="password" type="password" required autoComplete="current-password"/></label><br/><br/>
 {q.e&&<p className="err" role="alert">{MSG[q.e]??MSG.cred}</p>}<button>Se connecter</button></form></main>}
