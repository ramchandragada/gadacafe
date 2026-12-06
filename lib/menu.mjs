import originalCategories from './menu.json' with { type: 'json' };

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function menuItem(item) {
  const checkEgg = item.tags?.includes('check-egg') && item.diet === 'Veg';
  const dietClass = { Veg: 'veg', Egg: 'egg', 'Non-veg': 'meat' }[item.diet];
  const label = item.bestseller ? '<span class="mc-best">Bestseller</span>' : '';
  const description = item.description ? `<p>${escape(item.description)}</p>` : '';
  return `<li class="mc-item"><div class="mc-item-name"><h3>${escape(item.name)}</h3><span class="mc-price">₹${escape(item.price)}</span></div>${description}${item.availableNow===false?'<p>Currently unavailable</p>':''}
    <div class="mc-tags"><span class="mc-diet ${dietClass}">${checkEgg ? 'Ask about egg' : '<i aria-hidden="true"></i>' + item.diet}</span>${label}</div></li>`;
}

export function menuPage(categories=originalCategories, note="All prices in ₹") {
  const tabs = categories.map(c => `<a href="#cat-${escape(c.id)}" data-category="${escape(c.id)}">${escape(c.name)}</a>`).join('');
  const sections = categories.map((c, i) => `<section class="mc-category" id="cat-${escape(c.id)}" aria-labelledby="heading-${escape(c.id)}">
    <header class="mc-category-head"><h2 id="heading-${escape(c.id)}">${escape(c.name)}</h2>
    <img src="${escape(c.image)}" alt="${escape(c.alt)}" width="400" height="140" loading="${i ? 'lazy' : 'eager'}" decoding="async"></header>
    <ul class="mc-items">${c.items.map(menuItem).join('')}</ul></section>`).join('');
  return `<div class="mc-page"><header class="mc-intro"><h1>The cafe menu</h1>
    <p>Dine in or take away, any hour of the day.</p></header>
    <div class="mc-search"><label for="mc-query">Search the menu</label><div class="mc-search-field"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.75"/><path d="m15.6 15.6 5 5"/></svg><input id="mc-query" type="search" placeholder="Try bun maska, chai or biryani" autocomplete="off"><button type="button" hidden id="mc-clear">Clear</button></div></div>
    <nav class="mc-nav" aria-label="Menu categories">${tabs}</nav>
    <p class="mc-count" aria-live="polite" role="status" hidden></p>
    <div class="mc-sections">${sections}</div><p class="mc-note">${escape(note)}</p></div>
    <script src="/menu-search.js" defer></script>`;
}
