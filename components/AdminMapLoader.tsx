'use client'
import dynamic from 'next/dynamic'
export default dynamic(()=>import('./AdminMap'),{ssr:false,loading:()=><p className="note">Chargement de la carte…</p>})
