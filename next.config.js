const dev=process.env.NODE_ENV!=='production';
const routeOrigin=(()=>{try{return new URL(process.env.NEXT_PUBLIC_OSRM_URL||'https://router.project-osrm.org').origin}catch{return 'https://router.project-osrm.org'}})();
const csp=["default-src 'self'","img-src 'self' data: https:","style-src 'self' 'unsafe-inline'",
 "script-src 'self' 'unsafe-inline'"+(dev?" 'unsafe-eval'":""),
 `connect-src 'self' https://*.supabase.co ${routeOrigin}`+(dev?" ws://localhost:*":""),
 "frame-ancestors 'none'","base-uri 'self'","form-action 'self'"].join('; ');
module.exports={poweredByHeader:false,allowedDevOrigins:['192.168.100.3'],async headers(){return[{source:'/(.*)',headers:[
{key:'Content-Security-Policy',value:csp},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
{key:'Strict-Transport-Security',value:'max-age=63072000; includeSubDomains'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}]},
{source:'/admin/:path*',headers:[{key:'Cache-Control',value:'no-store'},{key:'X-Robots-Tag',value:'noindex'}]}]}};
