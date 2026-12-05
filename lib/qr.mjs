const cards = [
  { id: 'domain', code: 'menu-qr', label: 'Domain QR', domain: 'gada.cafe', url: 'https://gada.cafe/menu' },
  { id: 'temporary', code: 'temporary-menu-qr', label: 'Temporary QR', domain: 'Temporary menu QR', url: 'https://gada-cafe-solapur.ovoidaloes256.chatgpt.site/menu' },
];

export function qrPage() {
  const panels = cards.map(({ id, code, label, domain, url }) => `
    <article class="table-print-panel" data-card="${id}" aria-label="${label} table card">
      <div class="table-print-card">
        <img class="print-logo" width="328" height="105" src="/brand/gada-logo.svg" alt="GADA Cafe">
        <h2>Scan for the menu</h2>
        <img class="table-code" width="260" height="260" src="/brand/${code}.svg" alt="${label} linking to the GADA Cafe menu">
        <strong>${domain}</strong>
        <span>Solapur · Open 24×7</span>
      </div>
      <div class="qr-actions">
        <button type="button" data-print-card>Print A5 card</button>
        <a href="/brand/${code}.png" download>QR as PNG</a>
        <a href="/brand/${code}.svg" download>QR as SVG</a>
        <a href="${url}">Open QR destination</a>
      </div>
    </article>`).join('');
  return `
    <style>
      .qr-workshop{max-width:62rem;margin:auto;padding:clamp(2rem,5vw,5rem) 1rem 4rem;color:#681e28}
      .qr-workshop h1{font:700 clamp(2.4rem,6vw,4rem)/1.06 Georgia,serif;margin:0 0 .6rem}
      .qr-workshop .qr-help{max-width:42rem;line-height:1.55;color:#423532}
      .qr-workshop fieldset{border:0;margin:1.5rem 0 0;padding:0}
      .qr-workshop legend{margin-bottom:.55rem;font-weight:700}
      .qr-control{position:absolute;opacity:0;width:1px;height:1px}
      .qr-control + label,.qr-actions a,.qr-actions button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.5rem 1rem;box-sizing:border-box}
      .qr-control + label{cursor:pointer;border:1px solid #681e28;background:#fff9ec;color:#681e28;font-weight:700;margin:0 0 .8rem}
      .qr-control:checked + label,.qr-actions button{background:#681e28;color:#fff9ec}
      .qr-control:focus-visible + label{outline:3px solid #2d634f;outline-offset:3px}
      .table-print-panel{display:none}
      #qr-domain:checked ~ [data-card=domain],#qr-temporary:checked ~ [data-card=temporary]{display:block}
      .table-print-card{max-width:28rem;aspect-ratio:148/210;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(.55rem,2vw,1.4rem);background:#fff9ec;color:#681e28;border:8px double #946e35;padding:5%;position:relative;text-align:center;margin:1rem 0}
      .table-print-card:before,.table-print-card:after{content:"";position:absolute;left:8%;right:8%;height:.5rem;background:repeating-conic-gradient(#681e28 0% 25%,#fff9ec 0% 50%) 0 0/.5rem .5rem}
      .table-print-card:before{top:4%}.table-print-card:after{bottom:4%}
      .table-print-card .print-logo{width:48%;height:auto}
      .table-print-card h2{font:700 clamp(1.65rem,4vw,2.4rem)/1.08 Georgia,serif;margin:0;letter-spacing:-.04em}
      .table-print-card .table-code{width:68%;height:auto;aspect-ratio:1;display:block}
      .table-print-card strong{font:700 clamp(1.3rem,4vw,2rem)/1.1 Georgia,serif}
      .table-print-card span{color:#345345;font-weight:600}
      .qr-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.35rem}
      .qr-actions button{border:0;border-radius:3px;font:inherit;font-weight:700;cursor:pointer}.qr-actions a{color:#681e28;text-decoration:underline}
      @page{size:A5 portrait;margin:0}
      @media print{
        html,body{width:148mm!important;height:210mm!important;min-height:0!important;margin:0!important;padding:0!important;background:white!important}
        body *{visibility:hidden!important}
        body *:has(.qr-workshop),.qr-workshop,.qr-workshop fieldset,.table-print-panel{position:static!important;margin:0!important;padding:0!important;border:0!important;min-height:0!important;max-width:none!important}
        body :is(header,footer,nav),.qr-help,.qr-workshop h1,.qr-control,.qr-control + label,.qr-workshop legend,.qr-actions{display:none!important}
        .table-print-card,.table-print-card *{visibility:visible!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        .table-print-card{position:absolute;inset:0;max-width:none;width:148mm;height:210mm;gap:6mm;margin:0;padding:12mm;break-inside:avoid}
        .table-print-card h2{font-size:29pt}.table-print-card strong{font-size:23pt}
      }
    </style>
    <section class="qr-workshop"><h1>Menu table cards</h1>
      <p class="qr-help">Use the temporary QR for tables today. Switch to the gada.cafe card once the domain is connected. Print at actual size on A5 paper.</p>
      <fieldset><legend>Choose your card</legend>
        <input class="qr-control" type="radio" name="qr-card" id="qr-temporary" checked><label for="qr-temporary">Temporary QR</label>
        <input class="qr-control" type="radio" name="qr-card" id="qr-domain"><label for="qr-domain">gada.cafe QR</label>
        ${panels}
      </fieldset>
      <p class="qr-actions"><a href="/brand/gada-logo-and-qr-files.zip" download>Download logo and QR files (.zip)</a></p>
    </section><script src="/brand/print.js" defer></script>`;
}
