import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

// Minimal DOM for the menu wiring; no graphics context is needed.
class Element{
  constructor(tag='div',id=''){this.tag=tag;this.id=id;this.children=[];this.dataset={};this.style={setProperty(k,v){this[k]=v;}};this.attrs={};this.hidden=false;this.disabled=false;this.className='';this.classList={add:(...k)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...k])].join(' ');},remove:(...k)=>{this.className=this.className.split(' ').filter(x=>!k.includes(x)).join(' ');},toggle:(k,on)=>{const classes=new Set(this.className.split(' ').filter(Boolean));if(on)classes.add(k);else classes.delete(k);this.className=[...classes].join(' ');},add(){}};}
  append(...items){for(const i of items.filter(i=>i instanceof Element)){i.parentElement=this;this.children.push(i);}}
  prepend(...items){this.children.unshift(...items.filter(i=>i instanceof Element));}
  replaceChildren(...items){this.children=[];this.append(...items);}
  insertAdjacentHTML(){}
  get childElementCount(){return this.children.length;}
  setAttribute(k,v){this.attrs[k]=String(v);}
  matches(s){return s==='i'||s==='em'?this.tag===s:s==='button'?this.tag==='button':s==='[aria-pressed=true]'?this.attrs['aria-pressed']==='true':s.startsWith('.')?this.className.split(' ').includes(s.slice(1)):false;}
  querySelectorAll(s){return this.children.flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)]);}
  querySelector(s){return this.querySelectorAll(s)[0]??null;}
  focus(){if(globalThis.document.activeElement===this)return;globalThis.document.activeElement=this;this.onfocus?.();}
  blur(){globalThis.document.activeElement=null;}
  get offsetParent(){return this.hidden?null:{};}
  getClientRects(){return this.hidden?[]:[{}];}
}
globalThis.Image=class extends Element{constructor(){super('img');}};
const nodes=new Map();
for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){nodes.set(m[2],new Element(m[1],m[2]));}
const sections=[];
for(const m of html.matchAll(/<section\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)){
 const section=nodes.get(m[1]);sections.push(section);
 for(const id of m[2].matchAll(/\bid="([^"]+)"/g))section.append(nodes.get(id[1]));
}
globalThis.document={activeElement:null,createElement:t=>new Element(t),getElementById:id=>nodes.get(id)??[...nodes.values()].flatMap(n=>n.children).find(n=>n.id===id)??null,querySelectorAll:s=>s==='.screen'?sections:[]};
const storage=new Map([['drift-critters-garage-v1',JSON.stringify({earned:1000,owned:[],mods:{}})]]);
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
globalThis.confirm=()=>true;
const ui=await import('../js/ui.js');
const el=id=>document.getElementById(id);
const car=(box,id)=>el(box).children.find(c=>c.dataset.value===id);

test('main-menu Garage owns all shopping controls, not race selection',()=>{
 const section=id=>html.match(new RegExp('<section[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)</section>'))[1];
 assert.match(section('title'),/data-do="garage"/);
 assert.match(section('garage'),/id="workshop"/);
 assert.doesNotMatch(section('vehicle'),/id="workshop"|data-do="buyride"|data-do="resetmods"/);
});
test('shop selection, purchase, tune and reset do not alter the race loadout',()=>{
 ui.buildMenus(()=>{},()=>{});
 assert.equal(ui.settings.vehicle,'kart');
 assert.ok(!car('vehicle-cards','roadster').hidden&&!car('vehicle-cards','roadster').disabled,'everybody can look at it');
 assert.match(car('vehicle-cards','roadster').attrs['aria-label'],/locked/);
 assert.equal(car('online-vehicles','roadster').disabled,true);
 ui.show('garage');
 car('workshop-cards','roadster').onclick();
 assert.equal(ui.previewChoice().vehicle.id,'roadster');
 assert.equal(ui.chosen().vehicle.id,'kart');
 assert.equal(el('ride-buy').disabled,false);
 ui.workshopAction('buyride');
 assert.equal(car('online-vehicles','roadster').disabled,false);
 assert.equal(el('garage-coins').textContent,'700 coins');
 el('mod-drift').onclick();el('mod-drift').onclick();el('mod-drift').onclick();
 assert.equal(el('workshop-slots').textContent,'3/3 installed');
 assert.equal(el('mod-weight').disabled,true);
 ui.workshopAction('resetmods');
 assert.equal(el('garage-coins').textContent,'700 coins');
 ui.show('vehicle');
 assert.equal(ui.chosen().vehicle.id,'kart');
 assert.equal(ui.previewChoice().vehicle.id,'kart');
 assert.equal(el('garage').hidden,true);
 car('vehicle-cards','roadster').onclick({detail:1});
 assert.equal(ui.chosen().vehicle.id,'roadster');
 ui.show('garage');el('mod-drift').onclick();ui.show('vehicle');
 for(const mode of ['single','gp','sprint','drift','practice','trial']){
  ui.settings.mode=mode;
  assert.ok(ui.chosen().tunedVehicle.stats.drift>ui.chosen().vehicle.stats.drift,mode);
  assert.deepEqual(ui.chosen().mods,['drift']);
 }
 for(const box of ['vehicle-bars','online-bars','driver-bars'])assert.ok(parseFloat(el(box).querySelectorAll('em')[3].style.width)>0,box);
 ui.show('garage');ui.workshopAction('resetmods');ui.show('vehicle');
});

test('a locked car can be looked at before a race, but never raced or kept',()=>{
 ui.show('garage');
 car('workshop-cards','vortex').onclick();
 assert.equal(ui.previewChoice().vehicle.id,'vortex');
 assert.equal(el('ride-buy').textContent,'Unlock for 10,000 coins');
 assert.equal(el('ride-buy').disabled,true);
 ui.show('vehicle');car('vehicle-cards','vortex').onclick({detail:1});
 assert.equal(el('vehicle-next').disabled,true);assert.match(el('vehicle-next').textContent,/coins to go/);
 assert.equal(ui.takeRide(),false);assert.equal(ui.ownedRide('vortex'),false);
 ui.show('title');assert.notEqual(ui.chosen().vehicle.id,'vortex');
 ui.show('garage');car('workshop-cards','vortex').onclick();
 const fills=el('workshop-bars').querySelectorAll('i');
 assert.equal(fills[0].style.width,'100%');
 assert.ok(parseFloat(fills[0].style['--stat-excess'])>0);
 assert.ok(parseFloat(fills[1].style['--stat-excess'])>0);
 assert.ok(fills.slice(2).every(f=>f.style['--stat-excess']==='0%'));
 assert.ok(fills[0].parentElement.className.includes('over-cap'));
 car('workshop-cards','kart').onclick();
 assert.ok(fills.every(f=>f.style['--stat-excess']==='0%' && !f.parentElement.className.includes('over-cap')));
 const css=readFileSync(new URL('../club.css',import.meta.url),'utf8');
 assert.doesNotMatch(css,/\.bars\.has-overflow[^{}]*\{[^}]*padding/);
 assert.match(css,/\.bars \.over-cap i::after\{[^}]*left:100%/);
});

test('online finish coins immediately persist to the Garage and cannot be awarded twice',()=>{
 const key='drift-critters-garage-v1', before=JSON.parse(storage.get(key)).earned;
 const race={lapLimit:3,player:{place:3,finished:null,laps:[30,31]}};
 assert.equal(ui.awardRaceCoins(race,'online'),0);
 race.player.finished=92;race.player.laps.push(31);
 assert.equal(ui.awardRaceCoins(race,'online'),160);
 assert.equal(JSON.parse(storage.get(key)).earned,before+160);
 assert.equal(ui.awardRaceCoins(race,'online'),0);
 assert.equal(JSON.parse(storage.get(key)).earned,before+160);
});

test('online cup and drift results render shared standings and coin rewards',()=>{
 const a={name:'Host',driver:{id:'cat'},owner:'host',slot:0,finished:60,progress:100,netDrift:800};
 const b={name:'Guest',driver:{id:'dog'},owner:'guest',slot:1,finished:70,progress:100,netDrift:1200};
 const racers=[a,b], race={racers,player:a,order:racers};
 const rows=[{slot:1,place:1,time:70,score:1200,points:15},{slot:0,place:2,time:60,score:800,points:12}];
 const totals={0:24,1:30};
 ui.fillOnlineModeResults(race,{mode:'drift'},{rows,totals,final:true},[],108,0);
 assert.equal(el('results-title').textContent,'Drift Challenge');
 assert.equal(el('results-rows').children.length,2);
 assert.match(el('results-coins').textContent,/108 race coins/);
 ui.fillOnlineModeResults(race,{mode:'gp',cup:'city',index:3},{rows,totals,final:true},[],108,240);
 assert.match(el('results-title').textContent,/Final standings/);
 assert.match(el('results-coins').textContent,/240 cup bonus/);
});

test('minimap keeps distant forks and marker rings inside the canvas', () => {
  const old = Element.prototype.getContext, points = [];
  Element.prototype.getContext = () => ({
    beginPath() {}, closePath() {}, stroke() {}, fillRect() {},
    lineTo(x, y) { points.push([x, y]); }
  });
  try {
    const samples = [{ x: 0, z: 0 }, { x: 100, z: 60 }];
    const branch = [{ x: -80, z: 20 }, { x: 25, z: 175 }];
    ui.prepareHud({ main: { samples }, cuts: [{ samples: branch }] });
    assert.ok(points.length >= 4);
    for (const [x, y] of points) assert.ok(x >= 13 && x <= 187 && y >= 13 && y <= 187);
  } finally {
    if (old) Element.prototype.getContext = old;
    else delete Element.prototype.getContext;
  }
});
