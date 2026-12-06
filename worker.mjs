import {routeApi,operationalPage} from './ops/router.ts';
import {getSettings,getCatalog} from './ops/catalog.ts';
import {legalPage,legalTitles} from './ops/legal.ts';
import {scheduledBackup} from './ops/backup.ts';
import originalMenu from './lib/menu.json' with {type:'json'};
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
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function menuView(catalog){
 return catalog.categories.map(c=>{
  const original=originalMenu.find(m=>m.id===c.id);
  return {...c,alt:original?.alt||c.name,items:c.items.map(i=>({...i,bestseller:i.tags.includes('bestseller'),price:i.variants.length?i.variants.map(v=>v.label+' ₹'+v.price).join(' / '):String(i.basePrice)}))};
 });
}
function html(path,screen,options,catalog){
 const legacy=routes[path]||missing;
 const title=screen?.title||legalTitles[path]||legacy[0];
 const desc=screen?.title||legalTitles[path]||legacy[1];
 const customer=screen&&!screen.staff;
 const style=path==='/menu'?'menu':['/book','/cafemitra'].includes(path)?'booking':'';
 const schemaLive={...schema,geo:options.shopLatitude!=null&&options.shopLongitude!=null?{'@type':'GeoCoordinates',latitude:options.shopLatitude,longitude:options.shopLongitude}:undefined,hasMap:options.googleMapsUrl,sameAs:[options.instagramUrl,options.swiggyUrl,options.zomatoUrl].filter(Boolean)};
 if(options.onlineOrderingEnabled)schemaLive.potentialAction={'@type':'OrderAction',target:origin+'/order'};
 const schemaPage=catalog?{'@context':'https://schema.org','@type':'Menu',name:'GADA Cafe menu',hasMenuSection:catalog.categories.map(c=>({'@type':'MenuSection',name:c.name,hasMenuItem:c.items.map(i=>({'@type':'MenuItem',name:i.name,suitableForDiet:i.diet==='Veg'?'https://schema.org/VegetarianDiet':undefined,offers:(i.variants.length?i.variants:[{label:i.name,price:i.basePrice}]).map(v=>({'@type':'Offer',name:v.label,price:v.price,priceCurrency:'INR',availability:i.availableNow?'https://schema.org/InStock':'https://schema.org/OutOfStock'}))}))}))}:schemaLive;
 const body=screen?.body??(legalTitles[path]?legalPage(path,options):path==='/menu'?menuPage(menuView(catalog),options.taxMode==='A'?'Prices exclude 5% GST. Additional delivery and packaging charges appear at checkout.':'Menu prices shown in rupees. Delivery and packaging charges appear at checkout.') : legacy[2](options));
 return `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(desc)}"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#671d27">${!screen?'<link rel="canonical" href="'+origin+escapeHtml(path)+'">':''}<link rel="icon" href="/brand/gada-monogram.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/brand/gada-monogram.png"><link rel="stylesheet" href="/site.css">${!screen?.staff?'<link rel="preload" href="/fonts/serif.woff2" as="font" type="font/woff2" crossorigin>':''}${path==='/'?'<link rel="preload" href="/fonts/italic.woff2" as="font" type="font/woff2" crossorigin>':''}${style?'<link rel="stylesheet" href="/'+style+'.css">':''}${!screen?'<script type="application/ld+json">'+JSON.stringify(schemaPage).replace(/</g,'\\u003c')+'</script>':''}</head><body>${screen?.staff?body:header(path)+'<main id="main">'+(customer?'<p class="pilot-notice">Staff pilot · Use sample details. Orders here are practice requests.</p>':'')+body+'</main>'+footer(options)}</body></html>`;
}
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
export default {async scheduled(event,env,ctx){ctx.waitUntil(scheduledBackup(env));},async fetch(request,env,ctx){const url=new URL(request.url);let p=url.pathname;
if(p===probePath&&url.origin===origin)return new Response(proof,{headers:{'x-gada-domain':'active','cache-control':'no-store'}});
if(url.origin===s.hosting&&Date.now()>nextProbe&&ctx?.waitUntil){
  nextProbe=Date.now()+60000;ctx.waitUntil(checkDomain());
}
if(url.host==='www.gada.cafe'||url.protocol==='http:'&&url.host==='gada.cafe'||(ready||env?.CANONICAL_REDIRECT==='1')&&url.origin===s.hosting)return Response.redirect(origin+p+url.search,301);
if(p.startsWith('/ops/api/'))return routeApi(request,env);
if(p==='/cafemitra')return Response.redirect(url.origin+'/admin/reservations',302);
if(p.startsWith('/api/'))return p==='/api/bookings'&&request.method==='POST'?api(request,env):Response.json({error:'Use the staff portal.'},{status:401});
if(!['GET','HEAD'].includes(request.method))return response('Method not allowed','text/plain',405);
if(p==='/robots.txt')return response('User-agent: *\nDisallow: /','text/plain');
if(p==='/sitemap.xml')return response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+publics.map(v=>'<url><loc>'+origin+v+'</loc></url>').join('')+'</urlset>','application/xml');
if(Object.hasOwn(assets,p)){const [mime,base64]=assets[p];return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),{headers:{'content-type':mime,'cache-control':'public, max-age=86400','x-content-type-options':'nosniff'}});}
if(p.length>1&&p.endsWith('/'))return Response.redirect(url.origin+p.slice(0,-1)+url.search,301);
const screen=await operationalPage(request,env);
const catalog=p==='/menu'?await getCatalog(env):null;
const options=catalog?.settings||(screen?.staff?{}:await getSettings(env));
const status=screen?.status||(Object.hasOwn(routes,p)||Object.hasOwn(legalTitles,p)?200:404);
return new Response(request.method==='HEAD'?null:html(p,screen,options,catalog),{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'}});}};
