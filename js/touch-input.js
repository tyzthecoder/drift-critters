// Independent pointers allow steering + pedals + drift at the same time.
// Drift also holds the accelerator, so a two-thumb player can drift then slide
// back to Gas to release the boost without needing a third finger.
const HOLD = new Set(['left','right','gas','brake','drift','lookBack']);
export function touchState() {
  const pointers = new Map();
  const has = action => [...pointers.values()].includes(action);
  return {
    get active() { return pointers.size > 0; },
    has,
    start(id,action) { if(HOLD.has(action))pointers.set(id,action); },
    move(id,action) { if(pointers.has(id))pointers.set(id,HOLD.has(action)?action:null); },
    release(id) { pointers.delete(id); },
    clear() { pointers.clear(); },
    read() {
      const brake=has('brake'),drift=has('drift');
      return {
        throttle: brake ? 0 : +(has('gas') || drift),
        brake: +brake, steer: +has('left') - +has('right'), drift, lookBack:has('lookBack'),
        front: brake ? -1 : +(has('gas') && !drift), special: false
      };
    }
  };
}

// Only a real touch event activates touch mode on hybrid laptops. A phone/tablet
// starts in touch mode without requiring an external controller.
export function isTouchDevice(ua='',touchPoints=0,coarse=false) {
  return touchPoints>0 && (coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua));
}

export function bindTouchControls(root,state,activate,onAction,doc=globalThis.document) {
  if(!root)return {setEnabled(){},clear(){state.clear();}};
  let enabled=false;
  const pointers=new Map();
  const control = node => node?.closest?.('[data-touch]');
  const group = node => node?.closest?.('[data-touch-group]');
  const buttons=[...root.querySelectorAll('[data-touch]')];
  function paint(){
    for(const b of buttons)b.classList.toggle('held',state.has(b.dataset.touch));
  }
  function clear(){
    state.clear();
    for(const id of pointers.keys()) {
      try { if(root.hasPointerCapture(id))root.releasePointerCapture(id); }catch{}
    }
    pointers.clear();paint();
  }
  function release(e){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);state.release(e.pointerId);paint();}
  root.addEventListener('pointerdown',e=>{
    if(!enabled || e.pointerType!=='touch')return;
    const b=control(e.target);
    if(!b || !root.contains(b))return;
    e.preventDefault(); activate();
    const side=group(b);
    pointers.set(e.pointerId,side);
    state.start(e.pointerId,b.dataset.touch);
    try {root.setPointerCapture(e.pointerId);}catch{}
    paint();
  });
  root.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const b=control(doc.elementFromPoint(e.clientX,e.clientY));
    // Sliding between Gas/Drift (or the steering pair) never changes hands.
    state.move(e.pointerId,b && root.contains(b) && group(b)===pointers.get(e.pointerId)?b.dataset.touch:null);
    paint();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,release);
  // Window listeners cover browsers where capture failed or was released early.
  globalThis.addEventListener('pointerup',release);
  globalThis.addEventListener('pointercancel',release);
  root.addEventListener('contextmenu',e=>e.preventDefault());
  for(const b of root.querySelectorAll('[data-touch-action]'))b.addEventListener('click',()=>{
    if(enabled) { activate();onAction(b.dataset.touchAction); }
  });
  return {setEnabled(value){if(enabled===value)return;enabled=value;root.hidden=!value;if(!value)clear();},clear};
}
