// OpenStreetMap raster tiles use Web Mercator, with 256 pixels per tile.
export function bindDeliveryMap(form: HTMLFormElement, shopLat: number|null, shopLng: number|null) {
  const lat = form.elements.namedItem('lat') as HTMLInputElement;
  const lng = form.elements.namedItem('lng') as HTMLInputElement;
  const area = form.querySelector<HTMLElement>('#co-map')!;
  const panel = form.querySelector<HTMLElement>('#co-map-panel')!;
  const open = form.querySelector<HTMLButtonElement>('#co-map-open')!;
  let zoom = 14;
  let latitude = shopLat ?? 17.67;
  let longitude = shopLng ?? 75.92;
  let pinned = false;
  function center() {
    const size = 256 * 2 ** zoom;
    const radians = Math.max(-85, Math.min(85, latitude)) * Math.PI / 180;
    return {size, x:(longitude + 180) / 360 * size, y:(1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * size};
  }
  function draw() {
    const {x,y} = center();
    const width = area.clientWidth, height = area.clientHeight;
    area.replaceChildren();
    for (let col=Math.floor((x-width/2)/256);col<=Math.floor((x+width/2)/256);col++) {
      for (let row=Math.floor((y-height/2)/256);row<=Math.floor((y+height/2)/256);row++) {
        if(row<0 || row>=2**zoom) continue;
        const tile = new Image(256,256);
        tile.alt = '';
        tile.src = 'https://tile.openstreetmap.org/'+zoom+'/'+((col%2**zoom+2**zoom)%2**zoom)+'/'+row+'.png';
        tile.style.left = (col*256-x+width/2)+'px';
        tile.style.top = (row*256-y+height/2)+'px';
        area.append(tile);
      }
    }
    area.classList.toggle('has-pin',pinned);
  }
  open.onclick = () => {
    panel.hidden = !panel.hidden;
    open.setAttribute('aria-expanded',String(!panel.hidden));
    if(panel.hidden) return;
    pinned = lat.value !== '' && lng.value !== '' && lat.checkValidity() && lng.checkValidity();
    if(pinned){latitude=lat.valueAsNumber;longitude=lng.valueAsNumber;}
    draw();
  };
  area.onclick = e => {
    const {x,y,size}=center(), rect=area.getBoundingClientRect();
    longitude=((x+e.clientX-rect.left-rect.width/2)/size*360+360)%360-180;
    latitude=Math.atan(Math.sinh(Math.PI*(1-2*(y+e.clientY-rect.top-rect.height/2)/size)))*180/Math.PI;
    lat.value=latitude.toFixed(6);lng.value=longitude.toFixed(6);pinned=true;
    lng.dispatchEvent(new Event('input',{bubbles:true}));
    form.querySelector<HTMLElement>('#co-geo-status')!.textContent='Delivery pin updated.';
    draw();
  };
  form.querySelector<HTMLButtonElement>('#co-map-in')!.onclick=()=>{zoom=Math.min(19,zoom+1);draw();};
  form.querySelector<HTMLButtonElement>('#co-map-out')!.onclick=()=>{zoom=Math.max(10,zoom-1);draw();};
}
