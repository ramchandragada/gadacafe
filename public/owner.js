(() => {
  const $ = id => document.getElementById(id);
  const make = (tag,text) => { const e=document.createElement(tag); e.textContent=text;return e; };
  const message = text => { $('owner-feedback').textContent=text; };
  const day=$('owner-day');
  const dashboard=$('owner-dashboard');
  const statuses=['New','Confirmed','Seated/Picked up','Cancelled'];
  let sessionVersion=0;
  let seen=null, lastData='', audio=null, loading=false, loggedIn=false, editing=false, autoDay=true;
  const flashed=new Map();
  const istDate=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
  day.value=istDate();
  async function api(url,method='GET',body) {
    const res=await fetch(url,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});
    const data=await res.json();
    if(!res.ok)throw Object.assign(new Error(data.error||'Could not load CafeMitra.'),{status:res.status});
    return data;
  }
  function signedIn(on) {loggedIn=on;dashboard.hidden=!on;$('owner-login').hidden=on;if(!on){seen=null;lastData='';$('owner-list').replaceChildren();$('owner-stats').replaceChildren();}}
  async function toggleSound() {
    if(audio){await audio.close();audio=null;$('owner-sound').textContent='Enable sound';return;}
    try {audio=new AudioContext();await audio.resume();$('owner-sound').textContent='Mute sound';} catch {audio=null;message('This browser could not enable sound.');}
  }
  function beep() {
    if(!audio || audio.state!=='running')return;
    const tone=audio.createOscillator(), gain=audio.createGain(),start=audio.currentTime;
    tone.frequency.value=740;gain.gain.setValueAtTime(0.08,start);gain.gain.exponentialRampToValueAtTime(0.001,start+0.3);
    tone.connect(gain);gain.connect(audio.destination);tone.start(start);tone.stop(start+0.32);
  }
  function stats(rows,now) {
    const active=rows.filter(b=>b.status!=='Cancelled');
    const next=active.filter(b=>b.day+'T'+b.slot>=now && b.status!=='Seated/Picked up').map(b=>b.slot).sort()[0];
    const metrics=[['Total bookings',rows.length],['Dine-in',rows.filter(b=>b.type==='Dine-in').length],['Takeaway',rows.filter(b=>b.type==='Takeaway').length],['Guests expected',active.reduce((sum,b)=>sum+b.guests,0)],['Next slot',next||'—'],['Est. takeaway value','₹'+active.reduce((sum,b)=>sum+b.value,0)]];
    $('owner-stats').replaceChildren(...metrics.map(([label,value])=>{const box=make('div','');box.append(make('span',label),make('strong',value));return box;}));
  }
  function rowCard(b) {
    const row=make('article','');row.className='owner-row';
    if((flashed.get(b.id)||0)>Date.now())row.classList.add('owner-new');
    const heading=make('h2',b.number+' · '+b.name);row.append(heading);
    row.append(make('p',b.slot+' IST · '+b.type+(b.guests?' · '+b.guests+' guest'+(b.guests===1?'':'s'):'')));
    const phone=make('a',b.phone);phone.href='tel:+91'+b.phone;row.append(phone);
    if(b.items.length)row.append(make('p',b.items.map(i=>i.quantity+' × '+i.name+' (₹'+i.price+')').join(', ')+' · ₹'+b.value));
    if(b.note)row.append(make('p','Note: '+b.note));
    const actions=make('div','');actions.className='owner-actions';
    const label=make('label','Status');const select=make('select','');
    select.setAttribute('aria-label','Status for '+b.number);
    statuses.forEach(s=>select.add(new Option(s,s,false,s===b.status)));
    select.onchange=async()=>{editing=true;select.disabled=true;try{await api('/api/bookings/'+b.id,'PATCH',{status:select.value});message(b.number+' updated.');lastData='';} catch(e){message(e.message);select.value=b.status;} finally{editing=false;select.disabled=false;await refresh();}};
    label.append(select);actions.append(label);
    const remove=make('button','Delete');remove.type='button';remove.className='booking-text';
    remove.onclick=async()=>{if(!confirm('Permanently delete '+b.number+'?'))return;editing=true;remove.disabled=true;try{await api('/api/bookings/'+b.id,'DELETE');message(b.number+' deleted.');}catch(e){message(e.message);}finally{editing=false;remove.disabled=false;await refresh();}};
    actions.append(remove);row.append(actions);return row;
  }
  async function refresh() {
    if(loading||editing)return;
    if(autoDay && day.value!==istDate()){day.value=istDate();seen=null;lastData='';}
    const requested=day.value, version=sessionVersion;if(!requested)return;
    loading=true;
    try{
      const data=await api('/api/bookings?date='+encodeURIComponent(requested));
      if(day.value!==requested || version!==sessionVersion)return;
      signedIn(true);
      const rows=data.bookings,ids=new Set(rows.map(b=>b.id));
      const fresh=seen?rows.filter(b=>!seen.has(b.id)):[];
      for(const b of fresh)flashed.set(b.id,Date.now()+18000);
      if(fresh.length){beep();message(fresh.length+' new '+(fresh.length===1?'request.':'requests.'));}
      seen=ids;
      stats(rows,data.now);
      const representation=JSON.stringify(rows);
      if(lastData!==representation && !editing) {
        $('owner-list').replaceChildren(...(rows.length?rows.map(rowCard):[make('p','No bookings for this day yet.')]));
        lastData=representation;
      }
    }catch(e){if(version!==sessionVersion)return;if(e.status===401){const expired=loggedIn;signedIn(false);if(expired)message(e.message);}else message(e.message+' Retrying on the next refresh.');}
    finally {loading=false;if(day.value && day.value!==requested)refresh();}
  }
  $('owner-form').onsubmit=async e=>{
    e.preventDefault();const input=e.currentTarget.elements.passcode,button=$('owner-form').querySelector('button');button.disabled=true;
    try{await api('/api/login','POST',{passcode:input.value});input.value='';message('');signedIn(true);if(!audio)await toggleSound();await refresh();}
    catch(e){message(e.message);}finally{button.disabled=false;}
  };
  day.onchange=()=>{autoDay=day.value===istDate();seen=null;lastData='';$('owner-list').replaceChildren();$('owner-stats').replaceChildren();message('');refresh();};
  $('owner-out').onclick=async()=>{try{await api('/api/logout','POST',{});sessionVersion++;signedIn(false);message('Signed out.');}catch(e){message(e.message);}};
  $('owner-sound').onclick=toggleSound;
  refresh();setInterval(()=>{if(loggedIn)refresh();},5000);
})();
