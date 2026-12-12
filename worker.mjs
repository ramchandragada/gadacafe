import {routeApi, operationalPage} from './ops/router.ts';
import {getSettings} from './ops/catalog.ts';
import {legalPage, legalTitles} from './ops/legal.ts';
import {scheduledBackup} from './ops/backup.ts';
import {home,visit,header,footer} from './lib/pages.mjs';
import {settings as s} from './lib/settings.mjs';
import {api,bookPage,ownerPage} from './lib/bookings.mjs';
import {menuPage} from './lib/menu.mjs';
import {qrPage} from './lib/qr.mjs';
import assets from './generated-assets.mjs';
const origin='https://gada.cafe';
const routes={
 '/':['GADA Cafe | 24 Hour Irani Cafe in Solapur','Irani chai, bun maska and berry pulao on Akkalkot Road, Solapur. Find late night food, book a table or pre-order takeaway 24 hours a day.',home],
 '/menu':['Menu & Prices | GADA Cafe Solapur','Browse our full Irani cafe menu, from bun maska and akuri to Chicken Berry Pulao and desserts.',menuPage],
 '/visit':['Visit GADA Cafe | Akkalkot Road, Solapur','Find the cafe, get directions or call ahead. Open round the clock on Akkalkot Road, Solapur.',visit],
 '/book':['Table Booking & Pickup | GADA Cafe','Book a table or request a takeaway pre-order at GADA Cafe in Solapur.',bookPage],
 '/qr':['Printable Menu QR Card | GADA Cafe','Print a GADA Cafe table card or download the high-resolution menu QR code.',qrPage],
 '/cafemitra':['CafeMitra | GADA Cafe','Owner dashboard for GADA Cafe bookings.',ownerPage]};
const publics=Object.keys(routes).filter(p=>p!='/cafemitra');
const schema={'@context':'https://schema.org','@type':'Restaurant',name:'GADA Cafe',url:origin,logo:origin+'/brand/gada-logo.png',image:origin+'/brand/share.jpg',address:{'@type':'PostalAddress',streetAddress:'Shop No. 4, Shree Laxmi Chambers, Jodbasavna Chowk, Akkalkot Road',addressLocality:'Solapur',addressRegion:'Maharashtra',postalCode:'413005',addressCountry:'IN'},telephone:'+919860114104',email:'hungry@gada.cafe',openingHours:'Mo-Su 00:00-23:59',hasMenu:origin+'/menu',servesCuisine:['Irani','Parsi','Cafe'],priceRange:'₹₹',paymentAccepted:'Cash, Credit Card, Debit Card, UPI',sameAs:[s.instagram,s.swiggy,s.zomato]};
const missing=['Page not found | GADA Cafe','Find your way back to our menu.',()=>'<section class="wrap section"><h1>Lost your table?</h1><p>This page has moved or doesn’t exist. The menu is right here.</p><a class="btn fill" href="/menu">Back to the menu</a></section>'];
function html(path){let [title,desc,content]=Object.hasOwn(routes,path)?routes[path]:missing;let style=path==='/menu'?'menu':['/book','/cafemitra'].includes(path)?'booking':'';return `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><meta name="theme-color" content="#671d27"><link rel="canonical" href="${origin}${path}"><meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:url" content="${origin}${path}"><meta property="og:image" content="${origin}/brand/share.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${origin}/brand/share.jpg"><link rel="icon" href="/brand/gada-monogram.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/brand/gada-monogram.png"><link rel="stylesheet" href="/site.css">${style?'<link rel="stylesheet" href="/'+style+'.css?v=photo1">':''}${!publics.includes(path)?'<meta name="robots" content="noindex,nofollow">':''}<script type="application/ld+json">${JSON.stringify(schema)}</script></head><body>${header(path)}<main id="main">${content()}</main>${footer()}</body></html>`;}
const response=(v,type,status=200)=>new Response(v,{status,headers:{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
// Probe the canonical HTTPS origin in the background so the temporary menu QR
// keeps working until the registrar records and TLS certificate are active.
const probePath='/.well-known/gada-domain-ready';
const proof='GADA Café · Solapur · 6b13c95afce4';
let ready=false, nextProbe=0;
async function checkDomain(){
  try {
    const result=await fetch(origin+probePath,{redirect:'manual',signal:AbortSignal.timeout(3500)});
    ready=result.ok && result.headers.get('x-gada-domain')==='active' && await result.text()===proof;
  } catch { ready=false; }
}
function operationScreen(path,screen) {
  const content=screen.staff ? screen.body : header(path)+'<main id="main">'+screen.body+'</main>'+footer();
  const page=`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${screen.title} | GADA Cafe</title><meta name="robots" content="noindex,nofollow"><link rel="icon" href="/brand/gada-monogram.svg"><link rel="stylesheet" href="/site.css"></head><body>${content}</body></html>`;
  return new Response(page,{status:screen.status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
}
export default {async scheduled(event,env,ctx){ctx.waitUntil(scheduledBackup(env));},async fetch(request,env,ctx){const url=new URL(request.url);let p=url.pathname;
if(p===probePath&&url.origin===origin)return new Response(proof,{headers:{'x-gada-domain':'active','cache-control':'no-store'}});
if(url.origin===s.hosting&&Date.now()>nextProbe&&ctx?.waitUntil){
  nextProbe=Date.now()+60000;ctx.waitUntil(checkDomain());
}
if(url.host==='www.gada.cafe'||url.protocol==='http:'&&url.host==='gada.cafe'||(ready||env?.CANONICAL_REDIRECT==='1')&&url.origin===s.hosting)return Response.redirect(origin+p+url.search,301);
if(p.startsWith('/ops/api/'))return routeApi(request,env);
if(p.startsWith('/api/'))return api(request,env);
if(!['GET','HEAD'].includes(request.method))return response('Method not allowed','text/plain',405);
if(p==='/robots.txt')return response('User-agent: *\nAllow: /\nDisallow: /cafemitra\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml','text/plain');
if(p==='/sitemap.xml')return response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+publics.map(v=>'<url><loc>'+origin+v+'</loc></url>').join('')+'</urlset>','application/xml');
if(Object.hasOwn(assets,p)){const [mime,base64]=assets[p];return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),{headers:{'content-type':mime,'cache-control':'public, max-age=86400','x-content-type-options':'nosniff'}});}
if(p.length>1&&p.endsWith('/'))return Response.redirect(url.origin+p.slice(0,-1)+url.search,301);
if(p==='/order' && !(await getSettings(env)).onlineOrderingEnabled)return Response.redirect(url.origin+'/menu'+url.search,302);
if(Object.hasOwn(legalTitles,p))return operationScreen(p,{title:legalTitles[p],status:200,body:legalPage(p,await getSettings(env))});
const screen=await operationalPage(request,env);
if(screen)return operationScreen(p,screen);
return response(request.method==='HEAD'?null:html(p),'text/html; charset=utf-8',Object.hasOwn(routes,p)?200:404);}};
