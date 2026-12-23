import test from 'node:test';
import assert from 'node:assert/strict';
import { touchState, isTouchDevice, bindTouchControls } from '../js/touch-input.js';
import { listen, controlState } from '../js/input.js';

test('touch detection supports phones and coarse-pointer iPads but not ordinary desktop mice',()=>{
  assert.equal(isTouchDevice('iPhone',5,false),true);
  assert.equal(isTouchDevice('Macintosh',5,true),true);
  assert.equal(isTouchDevice('Windows',0,false),false);
  assert.equal(isTouchDevice('Windows',5,false),false);
  assert.equal(controlState(false,true).mode,'touch');
  assert.equal(controlState(true,true).mode,'gamepad');
  const s=controlState(false,true);s.use('gamepad');s.disconnect();assert.equal(s.mode,'touch');
});
test('two-thumb drift accelerates and steers; sliding to gas releases drift',()=>{
  const s=touchState();
  s.start(1,'left');s.start(2,'drift');
  assert.deepEqual(s.read(),{throttle:1,brake:0,steer:1,drift:true,lookBack:false,front:0,special:false});
  s.move(2,'gas');assert.deepEqual(s.read(),{throttle:1,brake:0,steer:1,drift:false,lookBack:false,front:1,special:false});
  s.move(1,'right');assert.equal(s.read().steer,-1);
  s.release(1);assert.equal(s.read().steer,0);
  s.release(2);assert.equal(s.read().throttle,0);
});
test('multiple pointers on one control do not cancel each other; brake takes priority',()=>{
  const s=touchState();s.start(10,'gas');s.start(11,'gas');s.release(10);
  assert.equal(s.read().throttle,1);
  s.start(12,'brake');assert.equal(s.read().throttle,0);assert.equal(s.read().brake,1);
  s.start(13,'left');s.start(14,'right');assert.equal(s.read().steer,0);
  s.start(15,'lookBack');assert.equal(s.read().lookBack,true);
  s.clear();assert.deepEqual(s.read(),{throttle:0,brake:0,steer:0,drift:false,lookBack:false,front:0,special:false});
});
function dom() {
  const events=()=>{const ls=new Map();return {addEventListener(n,fn){if(!ls.has(n))ls.set(n,[]);ls.get(n).push(fn);},emit(n,e){for(const fn of ls.get(n)??[])fn(e);}}};
  const group=()=>{const g={closest:q=>q==='[data-touch-group]'?g:null};return g;};
  const leftGroup=group(),pedalGroup=group(),rearGroup=group();
  const box=(x,y,size=80)=>({left:x,top:y,right:x+size,bottom:y+size});
  function button(action,g,rect){const b={...events(),dataset:{touch:action},held:false,rect,closest:q=>q==='[data-touch-group]'?g:null,getBoundingClientRect:()=>b.rect};b.classList={toggle(_,v){b.held=v}};return b;}
  const left=button('left',leftGroup,box(10,260)),right=button('right',leftGroup,box(100,260)),gas=button('gas',pedalGroup,box(700,260)),drift=button('drift',pedalGroup,box(700,170)),brake=button('brake',pedalGroup,box(610,260)),rear=button('lookBack',rearGroup,box(560,5,40));
  const pause={...events(),dataset:{touchAction:'pause'},getBoundingClientRect:()=>box(750,5,40)};
  const buttons=[left,right,gas,drift,brake,rear], capture=new Set();
  const root={...events(),hidden:true,querySelectorAll:q=>q==='[data-touch]'?buttons:[pause],setPointerCapture:id=>capture.add(id),hasPointerCapture:id=>capture.has(id),releasePointerCapture:id=>capture.delete(id)};
  const win=events(),doc=events();
  const e=(id,target,type='touch',x=0,y=0)=>({pointerId:id,target,pointerType:type,clientX:x,clientY:y,preventDefault(){}});
  const mid=b=>[(b.rect.left+b.rect.right)/2,(b.rect.top+b.rect.bottom)/2];
  const tap=(id,b,[x,y]=mid(b))=>root.emit('pointerdown',e(id,b,'touch',x,y));
  const move=(id,b,[x,y]=mid(b))=>root.emit('pointermove',e(id,root,'touch',x,y));
  return {root,win,doc,buttons,left,right,gas,drift,brake,rear,pause,capture,tap,move,e};
}
test('pointer capture and slide stay within the same thumb group; cancel/disable clears state',()=>{
  const d=dom(),s=touchState(),actions=[];
  globalThis.addEventListener=d.win.addEventListener;
  const ui=bindTouchControls(d.root,s,()=>{},a=>actions.push(a),d.doc);
  ui.setEnabled(true);assert.equal(d.root.hidden,false);
  d.tap(1,d.left);d.tap(2,d.drift);
  assert.equal(s.read().drift,true);assert(d.left.held&&d.drift.held);
  d.move(2,d.gas);assert.equal(s.read().throttle,1);assert.equal(s.read().drift,false);
  d.move(2,d.right);assert.equal(s.read().steer,1);assert.equal(s.read().brake,1); // far over to the left: the closest pedal, never the steering
  d.move(2,d.gas);assert.equal(s.read().throttle,1);
  d.move(1,null,[40,20]);assert.equal(s.read().steer,1); // a thumb that wanders off keeps steering
  d.root.emit('pointercancel',d.e(2,d.root));assert.equal(s.read().throttle,0);
  d.win.emit('pointerup',d.e(1,d.root));assert.equal(s.read().steer,0);
  d.pause.emit('click',{});assert.deepEqual(actions,['pause']);
  d.tap(3,d.gas);ui.setEnabled(false);assert.equal(d.root.hidden,true);assert.equal(s.active,false);assert.equal(d.gas.held,false);
});
test('listen integrates touch, keyboard, gamepad, menus and visibility without stuck controls',()=>{
  const d=dom();globalThis.addEventListener=d.win.addEventListener;globalThis.document=d.doc;
  let menu=false,pads=[];
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone',maxTouchPoints:5,getGamepads:()=>pads}});
  const actions=[],read=listen(a=>actions.push(a),()=>menu,d.root);
  assert.equal(read.controls.mode,'touch');read.setTouchEnabled(true);
  d.tap(1,d.left);d.tap(2,d.drift);assert.equal(read().throttle,1);assert(read().steer>.4);assert.equal(read(performance.now()+90).device,'touch');
  menu=true;assert.equal(read().throttle,0);assert.equal(d.drift.held,false);
  menu=false;d.tap(3,d.gas);d.doc.hidden=true;d.doc.emit('visibilitychange',{});assert.equal(read().throttle,0);d.doc.hidden=false;
  d.tap(4,d.gas);d.win.emit('keydown',{code:'KeyA',target:null,preventDefault(){}});assert.equal(read().steer,1);assert.equal(read().throttle,0);assert.equal(read.controls.mode,'keyboard');
  d.win.emit('keyup',{code:'KeyA'});
  const pad={index:0,connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
  pad.buttons[7]={value:1,pressed:true};pads=[pad];assert.equal(read().throttle,1);assert.equal(read.controls.mode,'gamepad');
  pads=[];assert.equal(read().throttle,0);assert.equal(read.controls.mode,'touch');
  read.setTouchEnabled(true);d.tap(5,d.gas);d.win.emit('blur',{});assert.equal(read().throttle,0);
  delete globalThis.document;
});

test('a press just beside a button counts, one far away or on a hidden button does not',()=>{
  const d=dom(),s=touchState();globalThis.addEventListener=d.win.addEventListener;
  const ui=bindTouchControls(d.root,s,()=>{},()=>{},d.doc);ui.setEnabled(true);
  d.tap(1,d.gas,[790,345]);assert.equal(s.read().throttle,1);ui.clear();
  d.tap(1,d.gas,[560,100]);assert.equal(s.active,false);
  d.gas.rect={left:0,top:0,right:0,bottom:0};d.tap(1,d.drift,[740,265]);assert.equal(s.read().drift,true);
});
test('when the browser says no finger is left, nothing is held, even if an event got lost',()=>{
  const d=dom(),s=touchState();globalThis.addEventListener=d.win.addEventListener;
  const ui=bindTouchControls(d.root,s,()=>{},()=>{},d.doc);ui.setEnabled(true);
  d.tap(1,d.gas);d.win.emit('touchend',{touches:[{}]});assert.equal(s.active,true);
  d.win.emit('touchend',{touches:[]});assert.equal(s.active,false);assert.equal(d.gas.held,false);
  d.tap(1,d.left);d.win.emit('orientationchange',{});assert.equal(s.active,false);
});
test('a second finger can press the small buttons, and one press is one press',()=>{
  const d=dom(),s=touchState(),actions=[];globalThis.addEventListener=d.win.addEventListener;
  const ui=bindTouchControls(d.root,s,()=>{},a=>actions.push(a),d.doc);ui.setEnabled(true);
  d.tap(1,d.gas);d.pause.emit('pointerup',d.e(2,d.pause,'touch',770,20));d.pause.emit('click',{});
  assert.deepEqual(actions,['pause']);
});
test('the top and bottom of Drift flip in the air',()=>{
  const s=touchState();s.start(1,'drift',.8);assert.equal(s.read().front,1);
  s.start(1,'drift',-.8);assert.equal(s.read().front,-1);s.start(1,'drift',.1);assert.equal(s.read().front,0);
});
test('sliding along the Drift button changes which way the trick goes, without letting go',()=>{
  const d=dom(),s=touchState();globalThis.addEventListener=d.win.addEventListener;
  const ui=bindTouchControls(d.root,s,()=>{},()=>{},d.doc);ui.setEnabled(true);
  const r=d.drift.rect,x=(r.left+r.right)/2;
  d.tap(1,d.drift,[x,r.top+3]);assert.equal(s.read().front,1);
  d.root.emit('pointermove',d.e(1,d.drift,'touch',x,r.bottom-3));
  assert.equal(s.read().drift,true);assert.equal(s.read().front,-1);
});
