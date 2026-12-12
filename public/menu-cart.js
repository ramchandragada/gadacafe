(() => {
  const key = 'gada.pickup.cart.v1';
  const cards = new Map([...document.querySelectorAll('[data-product]')].map(card => [card.dataset.product, card]));
  const dialog = document.querySelector('#mc-cart');
  const bar = document.querySelector('#mc-cart-open');
  const lines = new Map();
  const button = (text, label, step) => {
    const el = document.createElement('button');
    el.type = 'button'; el.textContent = text; el.ariaLabel = label; el.dataset.adjust = String(step);
    return el;
  };
  function lookup(id) {
    const [product, variant] = id.split('~');
    const card = cards.get(product);
    if (!card) return;
    const select = card.querySelector('select');
    if (!/^\d+$/.test(variant) || (select ? !select.options[Number(variant)] : variant !== '0')) return;
    const option = select?.options[Number(variant)];
    const name = card.querySelector('h3').textContent;
    return {name: option ? name+' · '+option.textContent.split(' · ')[0] : name, price: Number(option?.dataset.price || card.dataset.price)};
  }
  function selected(card) { return card.dataset.product+'~'+(card.querySelector('select')?.value || '0'); }
  function controls(id) {
    const qty = lines.get(id) || 0, name = lookup(id).name;
    if (!qty) return [button('Add', 'Add '+name, 1)];
    const count = document.createElement('span'); count.textContent = String(qty);
    const plus = button('+','Increase '+name,1); plus.disabled = qty >= 99;
    return [button('−','Decrease '+name,-1), count, plus];
  }
  function render(cartFocus) {
    let count = 0, total = 0;
    const rows = [];
    for (const [id,qty] of lines) {
      const item = lookup(id);
      count += qty; total += qty*item.price;
      const row = document.createElement('div'); row.className = 'mc-line'; row.dataset.line = id;
      const name = document.createElement('strong'); name.textContent = item.name;
      const amount = document.createElement('span'); amount.textContent = '₹'+qty*item.price;
      const stepper = document.createElement('div'); stepper.className = 'mc-controls'; stepper.append(...controls(id));
      row.append(name,amount,stepper); rows.push(row);
    }
    document.querySelector('#mc-lines').replaceChildren(...rows);
    document.querySelector('#mc-total').textContent = count ? 'Subtotal ₹'+total+' · before taxes' : 'Your cart is empty.';
    const checkout = document.querySelector('#mc-checkout');
    checkout.hidden = !count;
    checkout.href = '/book?type=takeaway&cart=1#'+new URLSearchParams([...lines].map(([id,q])=>[id,String(q)]));
    bar.hidden = !count; bar.textContent = count+' '+(count===1?'item':'items')+' · ₹'+total+'  |  View cart';
    if (cartFocus) (dialog.querySelector(cartFocus) || document.querySelector('#mc-close')).focus();
  }
  function refresh(card, focusStep) {
    const el = card.querySelector('.mc-controls');
    el.replaceChildren(...controls(selected(card)));
    if (focusStep) (el.querySelector('[data-adjust="'+focusStep+'"]:enabled') || el.querySelector('button')).focus({preventScroll:true});
  }
  try {
    for (const [id,qty] of JSON.parse(localStorage.getItem(key) || '[]')) {
      if (lookup(id) && Number.isInteger(qty) && qty>0 && qty<=99) lines.set(id,qty);
    }
  } catch {}
  for (const card of cards.values()) {
    refresh(card); card.querySelector('select')?.addEventListener('change',()=>refresh(card));
  }
  document.addEventListener('click', e => {
    const action = e.target.closest('button[data-adjust]'); if (!action) return;
    const line = action.closest('[data-line]'), card = action.closest('[data-product]');
    const id = line?.dataset.line || selected(card);
    const qty = Math.max(0,Math.min(99,(lines.get(id)||0)+Number(action.dataset.adjust)));
    if (qty) lines.set(id,qty); else lines.delete(id);
    try { localStorage.setItem(key,JSON.stringify([...lines])); } catch {}
    refresh(cards.get(id.split('~')[0]),card && action.dataset.adjust);
    render(line && '[data-line="'+CSS.escape(id)+'"] [data-adjust="'+action.dataset.adjust+'"]:enabled');
  });
  bar.onclick = ()=>dialog.showModal();
  document.querySelector('#mc-close').onclick = ()=>dialog.close();
  window.addEventListener('pageshow', e=>{if(e.persisted)location.reload();});
  render();
})();
