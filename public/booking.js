(() => {
  const $ = id => document.getElementById(id);
  const form = $('gada-book-form');
  const fields = form.elements;
  const feedback = $('book-feedback');
  const submit = form.querySelector('button[type="submit"]');
  const picked = new Map();
  const fromCart = new URLSearchParams(location.search).get('cart') === '1';
  const storageKey = 'gada.pickup.cart.v1';
  let key = crypto.randomUUID();
  let pending = false;
  const now = () => new Date(Date.now()+19800000).toISOString().slice(0,16);
  const message = text => { feedback.textContent = text; };
  const make = (tag,text) => { const el=document.createElement(tag); el.textContent=text; return el; };

  const slotTimes = Array.from({length:48}, (_, index) =>
    String(Math.floor(index / 2)).padStart(2, '0') + (index % 2 ? ':30' : ':00')
  );
  let renderedSlots = '';
  function refreshTimes() {
    const stamp = now();
    const today = stamp.slice(0, 10);
    const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
    const earliest = stamp.slice(11) >= '23:30' ? tomorrow : today;
    fields.day.min = earliest;
    const advanced = fields.day.value < earliest;
    if (advanced) fields.day.value = earliest;
    const day = fields.day.value;
    const available = slotTimes.filter(time => day + 'T' + time > stamp);
    const signature = day + available[0];
    $('slot-hint').textContent = day === tomorrow && earliest === tomorrow
      ? 'Today’s slots have ended. Showing tomorrow’s times from midnight.' : '';
    if (signature === renderedSlots && !advanced) return;
    renderedSlots = signature;
    const current = fields.slot.value;
    const prompt = new Option('Choose a time', '');
    prompt.disabled = true;
    fields.slot.replaceChildren(prompt, ...available.map(time => new Option(time, time)));
    fields.slot.value = !advanced && available.includes(current) ? current : '';
  }
  window.addEventListener('pageshow', refreshTimes);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshTimes();
  });
  fields.slot.addEventListener('focus', refreshTimes);
  function changeType() {
    const dine=fields.type.value==='Dine-in';
    const options=$('pickup-options');
    if (!dine && options) { $('pick-item').append(options.content); options.remove(); }
    $('dine-in-guests').hidden=!dine;
    fields.guests.disabled=!dine;
    $('takeaway-items').hidden=dine;
    $('takeaway-items').disabled=dine;
    submit.textContent=dine?'Request a table':'Request a pickup';
  }
  function showPicked() {
    if (fromCart) {
      const entries = [...picked].map(([id,item])=>[id,item.quantity]);
      try { localStorage.setItem(storageKey,JSON.stringify(entries)); } catch {}
      history.replaceState(null,'',location.pathname+location.search+'#'+new URLSearchParams(entries));
    }
    const list=$('picked-items');
    list.replaceChildren();
    let total=0;
    for (const [id,item] of picked) {
      const row=make('li','');
      row.append(make('span',item.quantity+' × '+item.name+' · ₹'+item.quantity*item.price));
      const remove=make('button','Remove'); remove.type='button'; remove.className='booking-text';
      remove.setAttribute('aria-label','Remove '+item.name);
      remove.onclick=()=>{picked.delete(id);showPicked();};
      row.append(remove);list.append(row);total+=item.price*item.quantity;
    }
    $('estimate').textContent=picked.size?'Estimated pickup total ₹'+total+' · exclusive of taxes':'';
  }
  function addItem() {
    const selector=$('pick-item');
    const quantity=Number($('pick-qty').value);
    if (!selector.value || !Number.isInteger(quantity)||quantity<1||quantity>99) { message('Choose an item and a quantity between 1 and 99.');return false; }
    const opt=selector.selectedOptions[0];
    const [id,version]=opt.value.split('~');
    const newQuantity=(picked.get(opt.value)?.quantity||0)+quantity;
    if(newQuantity>99) {message('You can request up to 99 of one item.');return false;}
    picked.set(opt.value,{id,variant:Number(version),quantity:newQuantity,name:opt.dataset.name,price:Number(opt.dataset.price)});
    selector.value='';$('pick-qty').value='1';showPicked();message('Item added.');return true;
  }
  $('add-item').onclick=addItem;
  fields.day.addEventListener('change',refreshTimes);
  form.querySelectorAll('[name="type"]').forEach(input=>input.addEventListener('change',changeType));
  if (new URLSearchParams(window.location.search).get('type')?.toLowerCase() === 'takeaway') {
    fields.type.value = 'Takeaway';
  }
  refreshTimes();changeType();
  if (fromCart && fields.type.value==='Takeaway') {
    const options = new Map([...$('pick-item').options].map(opt=>[opt.value,opt]));
    for (const [selection,value] of new URLSearchParams(location.hash.slice(1))) {
      const opt=options.get(selection), quantity=Number(value);
      if (!opt || !opt.value || !Number.isInteger(quantity) || quantity<1 || quantity>99) continue;
      const [id,variant]=selection.split('~');
      picked.set(selection,{id,variant:Number(variant),quantity,name:opt.dataset.name,price:Number(opt.dataset.price)});
    }
    showPicked();
  }
  setInterval(()=>{if(!pending&&!$('booking-form-panel').hidden)refreshTimes();},60000);

  function success(b) {
    if(fromCart && b.type==='Takeaway') {
      try { localStorage.removeItem(storageKey); } catch {}
      history.replaceState(null,'',location.pathname+'?type=takeaway');
    }
    $('booking-form-panel').hidden=true;
    const area=$('booking-success');area.hidden=false;
    const heading=make('h2','Thank you, '+b.name+'!'); heading.tabIndex=-1;
    const receipt=make('dl','');receipt.className='booking-receipt';
    const details=[['Booking number',b.number],['Visit',b.type],['When',b.day+' at '+b.slot+' IST'],['Mobile',b.phone]];
    if(b.type==='Dine-in')details.push(['Guests',b.guests]);
    if(b.items.length)details.push(['Pickup items',b.items.map(x=>x.quantity+' × '+x.name+' (₹'+x.price+' each)').join(', ')],['Estimated total','₹'+b.value+' before taxes']);
    if(b.note)details.push(['Note',b.note]);
    details.push(['Status',b.status]);
    for(const [label,value] of details)receipt.append(make('dt',label),make('dd',value));
    const wa=make('a','Message us on WhatsApp');
    wa.className='booking-primary';wa.href='https://wa.me/919860114104?text='+encodeURIComponent('Hello GADA Cafe, I am checking on my '+b.type.toLowerCase()+' request '+b.number+'.');
    const again=make('a','Make another request');again.className='booking-light';again.href='/book';
    area.replaceChildren(heading,make('p','Your request has reached the cafe. Quote your booking number when you get in touch.'),receipt,wa,again);
    heading.focus();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(pending)return;
    if(fields.type.value==='Takeaway' && $('pick-item').value && !addItem())return;
    if(fields.day.value+'T'+fields.slot.value<=now()) {refreshTimes();message('That slot has passed. Please choose a new time.');return;}
    const body={requestKey:key,name:fields.name.value,phone:fields.phone.value,type:fields.type.value,day:fields.day.value,slot:fields.slot.value,guests:Number(fields.guests.value),note:fields.note.value,items:Array.from(picked.values(),({id,variant,quantity})=>({id,variant,quantity}))};
    pending=true;submit.disabled=true;
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),35000);
    try {
      message('Sending your request…');
      const res=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
      const data=await res.json();
      if(!res.ok)throw new Error(data.error||'Please try again.');
      message('');success(data.booking);
    } catch(error) {message(error instanceof TypeError || error.name==='AbortError'?'We could not confirm the connection. Retry with the same details to check your request.':error.message);}
    finally {clearTimeout(timer);pending=false;submit.disabled=false;}
  };
})();
