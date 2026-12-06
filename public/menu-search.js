(() => {
  const input = document.querySelector('#mc-query');
  if (!input) return;
  const clear = document.querySelector('#mc-clear');
  const result = document.querySelector('.mc-count');
  const links = [...document.querySelectorAll('.mc-nav a')];
  const sections = [...document.querySelectorAll('.mc-category')].map((section, index) => ({
    section,
    link: links[index],
    rows: [...section.querySelectorAll('.mc-item')].map(row => ({
      row,
      text: (section.querySelector('h2').textContent + ' ' + row.textContent).toLowerCase()
    }))
  }));
  function filter() {
    const query = input.value.trim().toLowerCase();
    const words = query.split(/\s+/);
    let total = 0;
    for (const {section, link, rows} of sections) {
      let count = 0;
      for (const {row, text} of rows) {
        row.hidden = !words.every(word => text.includes(word));
        if (!row.hidden) count++;
      }
      section.hidden = link.hidden = count === 0;
      total += count;
    }
    clear.hidden = !input.value;
    result.hidden = !query;
    result.textContent = total ? total + (total === 1 ? ' item found.' : ' items found.') : 'No items found. Try another dish or category.';
    document.querySelector('.mc-nav').hidden = total === 0;
  }
  input.addEventListener('input', filter);
  clear.addEventListener('click', () => { input.value = ''; filter(); input.focus(); });
  function markCurrent(id) {
    for (const link of links) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.find(entry => entry.isIntersecting);
      if (visible) markCurrent(visible.target.id);
    }, { rootMargin: '-15% 0px -65% 0px' });
    sections.forEach(({section}) => observer.observe(section));
  }
  links.forEach(link => link.addEventListener('click', () => markCurrent(link.hash.slice(1))));
  if (sections.length) markCurrent(location.hash.slice(1) || sections[0].section.id);
})();
