const portalNames: Record<string,string> = {admin:"Manager's desk",kitchen:"Kitchen display",waiter:"Waiter station",rider:"Delivery shift"};
const sections: Record<string,Record<string,string>> = {
 admin:{orders:'Live orders',manual:'Enter order',tables:'Tables',reservations:'Reservations',menu:'Menu',staff:'Staff',cash:'Riders and cash',customers:'Customers',reports:'Reports',settings:'Settings',audit:'Audit log',health:'Health'},
 kitchen:{tickets:'Kitchen tickets',batch:'Batch cooking',availability:'Item availability',overview:'Shift overview'},
 waiter:{tables:'Tables',ready:'Ready to serve'}, rider:{deliveries:'Deliveries',shift:'My shift'}
};
function esc(s:string){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
export function staffPage(path:string,user:{id:string;role:string;name:string}):string|null{
 const [,portal,tab]=path.split('/');
 if(!portalNames[portal])return null;
 const nav=sections[portal],section=tab||Object.keys(nav)[0];
 if(!Object.hasOwn(nav,section))return null;
 const base='/'+portal;
 return `<link rel="stylesheet" href="/staff.css?v=roles-audit"><section id="staff-app" class="staff-app" data-portal="${portal}" data-tab="${section}" data-id="${esc(String(user.id))}" data-role="${esc(user.role)}"><aside class="staff-rail"><a href="/" class="staff-identity"><img src="/brand/gada-monogram.svg" width="46" height="46" alt=""><span>GADA Cafe<small>${portalNames[portal]}</small></span></a><nav aria-label="Staff workspace">${Object.entries(nav).map(([k,v],i)=>`<a href="${base}${i?'/'+k:''}" ${section===k?'aria-current="page"':''}>${v}</a>`).join('')}</nav></aside><div class="staff-main"><header class="staff-top"><span id="staff-live" role="status">Connecting…</span><span>${esc(user.name)}</span><button type="button" data-action="sound">Enable sound</button><button type="button" data-action="logout">${portal==='waiter'?'Switch waiter':'Sign out'}</button></header><h1>${nav[section]}</h1><div id="staff-alert" role="status" aria-live="polite"></div><div id="staff-utility"></div><div id="staff-content" aria-busy="true"><p>Loading ${nav[section].toLowerCase()}…</p></div></div><dialog id="staff-dialog"><header><h2 id="dialog-title">Details</h2><button type="button" data-action="close" aria-label="Close details">Close</button></header><div id="staff-detail"></div><p id="staff-dialog-error" role="alert"></p></dialog><section id="staff-print" aria-label="Print preview"></section></section><script defer src="/ops-staff.js?v=roles-audit"></script>`;
}
