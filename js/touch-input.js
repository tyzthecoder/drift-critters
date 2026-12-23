// The on-screen driving buttons: which finger holds what. Every finger is on its own, so steering, pedals and drift all work at once.
// Drift also holds the accelerator, so two thumbs are enough: drift, then roll the thumb back to Gas to release the boost.
const HOLD = new Set(['left','right','gas','brake','drift','lookBack']);
export function touchState() {
  const pointers = new Map(); // finger -> { action, at }. at: how high on the button it is, 1 = top edge, -1 = bottom edge
  const find = action => [...pointers.values()].find(p => p.action === action);
  const has = action => !!find(action);
  return {
    get active() { return pointers.size > 0; },
    has,
    start(id,action,at=0) { if(HOLD.has(action))pointers.set(id,{action,at}); },
    move(id,action,at=0) { if(pointers.has(id))pointers.set(id,{action:HOLD.has(action)?action:null,at}); },
    release(id) { pointers.delete(id); },
    clear() { pointers.clear(); },
    read() {
      const brake=has('brake'),drift=has('drift'),at=find('drift')?.at ?? 0;
      return {
        throttle: brake ? 0 : +(has('gas') || drift),
        brake: +brake, steer: +has('left') - +has('right'), drift, lookBack:has('lookBack'),
        // in the air: the top of the Drift button flips forwards, the bottom backwards, the middle leaves it to the steering
        front: brake ? -1 : has('gas') && !drift ? 1 : at > 0.4 ? 1 : at < -0.4 ? -1 : 0, special: false
      };
    }
  };
}

// Only a real touch event activates touch mode on hybrid laptops. A phone/tablet
// starts in touch mode without requiring an external controller.
export function isTouchDevice(ua='',touchPoints=0,coarse=false) {
  return touchPoints>0 && (coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua));
}

export const REACH = {
  slop: 34,   // pixels outside a button that still count as pressing it
  stay: 10,   // a finger sliding between two buttons has to be this much closer to the other one, so it never flickers
};
const gap = (r,x,y) => Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom));
// The button a finger means: the closest one of its group. Thumbs wander during a race, so once it is down it always holds one.
export function closest(spots,x,y,now=null) {
  let best=null,score=Infinity;
  for(const s of spots){
    const d=gap(s.rect,x,y)-(s.action===now?REACH.stay:0);
    if(d<score || (d===score && best && Math.hypot(x-(s.rect.left+s.rect.right)/2,y-(s.rect.top+s.rect.bottom)/2)<Math.hypot(x-(best.rect.left+best.rect.right)/2,y-(best.rect.top+best.rect.bottom)/2))){best=s;score=d;}
  }
  return best && {action:best.action,off:gap(best.rect,x,y),at:Math.max(-1,Math.min(1,1-2*(y-best.rect.top)/Math.max(1,best.rect.bottom-best.rect.top)))};
}

// onPress(action) is called when a finger starts holding something new, for the little buzz
export function bindTouchControls(root,state,activate,onAction,doc=globalThis.document,onPress=()=>{}) {
  if(!root)return {setEnabled(){},clear(){state.clear();}};
  let enabled=false, tapped=-Infinity;
  const pointers=new Map(); // finger -> { spots, action }
  const zone = node => node?.closest?.('[data-touch-group]');
  const buttons=[...root.querySelectorAll('[data-touch]')];
  const paint=()=>{ for(const b of buttons)b.classList.toggle('held',state.has(b.dataset.touch)); };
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
    const group=zone(e.target);
    if(!group)return;
    e.preventDefault(); activate();
    // hidden buttons (Gas with automatic acceleration, steering while tilting) have no size
    const spots=buttons.filter(b=>zone(b)===group).map(b=>({action:b.dataset.touch,rect:b.getBoundingClientRect()})).filter(s=>s.rect.right>s.rect.left);
    const hit=closest(spots,e.clientX,e.clientY);
    if(!hit || hit.off>REACH.slop)return;
    pointers.set(e.pointerId,{spots,action:hit.action});
    state.start(e.pointerId,hit.action,hit.at);
    try {root.setPointerCapture(e.pointerId);}catch{}
    paint(); onPress(hit.action);
  });
  root.addEventListener('pointermove',e=>{
    const finger=pointers.get(e.pointerId);
    if(!finger)return;
    const hit=closest(finger.spots,e.clientX,e.clientY,finger.action);
    if(hit.action===finger.action){state.move(e.pointerId,hit.action,hit.at);return;} // sliding up or down the same button: its top and bottom are different tricks
    finger.action=hit.action;
    state.move(e.pointerId,hit.action,hit.at);
    paint(); onPress(hit.action);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,release);
  // Window listeners cover browsers where capture failed or was released early.
  globalThis.addEventListener('pointerup',release);
  globalThis.addEventListener('pointercancel',release);
  // and when the browser says no finger is left on the glass, nothing can be held, whatever got lost on the way
  for(const name of ['touchend','touchcancel'])globalThis.addEventListener(name,e=>{if(pointers.size && e.touches?.length===0)clear();},{passive:true});
  for(const name of ['orientationchange','pagehide'])globalThis.addEventListener(name,clear);
  root.addEventListener('contextmenu',e=>e.preventDefault());
  // no zooming, scrolling, text magnifier or going back a page from the driving buttons
  root.addEventListener('touchstart',e=>{if(enabled && e.cancelable && zone(e.target))e.preventDefault();},{passive:false});
  doc?.addEventListener?.('touchmove',e=>{if(enabled && e.cancelable)e.preventDefault();},{passive:false});
  // Pause, camera and so on. A browser makes no click for a second finger, so while steering only the finger itself tells.
  for(const b of root.querySelectorAll('[data-touch-action]')){
    const go=()=>{ if(enabled){activate();onPress(b.dataset.touchAction);onAction(b.dataset.touchAction);} };
    b.addEventListener('pointerup',e=>{
      if(!enabled || e.pointerType!=='touch')return;
      const r=b.getBoundingClientRect();
      if(gap(r,e.clientX,e.clientY)>REACH.slop)return;
      tapped=performance.now(); go();
    });
    b.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault();},{passive:false}); // or its click lands on the menu that just opened
    b.addEventListener('click',()=>{ if(performance.now()-tapped>600)go(); });
  }
  return {setEnabled(value){if(enabled===value)return;enabled=value;root.hidden=!value;if(!value)clear();},clear};
}
