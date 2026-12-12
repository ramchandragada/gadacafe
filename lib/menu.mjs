import categories from './menu.json' with { type: 'json' };

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

import { portions } from './portions.mjs';

function menuItem(item) {
  const checkEgg = item.tags?.includes('check-egg') && item.diet === 'Veg';
  const dietClass = { Veg: 'veg', Egg: 'egg', 'Non-veg': 'meat' }[item.diet];
  const label = item.bestseller ? '<span class="mc-best">Bestseller</span>' : '';
  const description = item.description ? `<p>${escape(item.description)}</p>` : '';
  const choices = portions(item);
  const selector = choices.length > 1 ? `<label class="mc-portion"><span>Option</span><select aria-label="Option for ${escape(item.name)}">${choices.map((v,n)=>`<option value="${n}" data-price="${v.price}">${escape(v.label)} · ₹${v.price}</option>`).join('')}</select></label>` : '';
  return `<li class="mc-item" data-product="${escape(item.id)}" data-price="${choices[0].price}"><div class="mc-copy"><div class="mc-tags"><span class="mc-diet ${dietClass}">${checkEgg ? 'Ask about egg' : '<i aria-hidden="true"></i>' + item.diet}</span>${label}</div><h3>${escape(item.name)}</h3><strong class="mc-price">₹${choices.length>1?Math.min(...choices.map(v=>v.price))+' onwards':choices[0].price}</strong>${description}${selector}</div>
    <div class="mc-photo"><img src="/images/products/${escape(item.id)}.webp" width="120" height="110" alt="" loading="lazy" decoding="async"><div class="mc-controls"><button type="button" data-adjust="1" aria-label="Add ${escape(item.name)}">Add</button></div></div></li>`;

}

export function menuPage() {
  const tabs = categories.map(c => `<a href="#cat-${c.id}" data-category="${c.id}">${escape(c.name)}</a>`).join('');
  const sections = categories.map((c, i) => `<section class="mc-category" id="cat-${c.id}" aria-labelledby="heading-${c.id}">
    <header class="mc-category-head"><h2 id="heading-${c.id}">${escape(c.name)}</h2>
    <img src="${c.image}" alt="${escape(c.alt)}" width="400" height="140" loading="${i ? 'lazy' : 'eager'}" decoding="async"></header>
    <ul class="mc-items">${c.items.map(menuItem).join('')}</ul></section>`).join('');
  return `<div class="mc-page"><header class="mc-intro"><h1>The cafe menu</h1>
    <p>Choose your dishes for pickup at GADA Cafe.</p></header>
    <div class="mc-search"><label for="mc-query">Search the menu</label><div class="mc-search-field"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.75"/><path d="m15.6 15.6 5 5"/></svg><input id="mc-query" type="search" placeholder="Try bun maska, chai or biryani" autocomplete="off"><button type="button" hidden id="mc-clear">Clear</button></div></div>
    <nav class="mc-nav" aria-label="Menu categories">${tabs}</nav>
    <p class="mc-count" aria-live="polite" role="status" hidden></p>
    <div class="mc-sections">${sections}</div><p class="mc-note">All prices in ₹, exclusive of taxes. Food images are illustrative.</p></div>
    <button class="mc-cart-bar" id="mc-cart-open" type="button" hidden></button><dialog class="mc-drawer" id="mc-cart" aria-labelledby="mc-cart-title"><div class="mc-drawer-head"><h2 id="mc-cart-title">Your pickup cart</h2><button type="button" id="mc-close">Close</button></div><div id="mc-lines"></div><p id="mc-total"></p><a id="mc-checkout" class="mc-checkout" href="/book?type=takeaway">Continue to pickup</a></dialog>
    <script src="/menu-cart.js" defer></script><script src="/menu-search.js" defer></script>`;
}
