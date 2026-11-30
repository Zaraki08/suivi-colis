import { SpeedInsights } from "@vercel/speed-insights/next"
import './globals.css'
export const metadata={title:'Suivi de colis',description:'Suivez votre colis avec votre numéro.'}
export default function L({children}:{children:React.ReactNode}){return <html lang="fr"><body>{children} <SpeedInsights /></body></html>}
