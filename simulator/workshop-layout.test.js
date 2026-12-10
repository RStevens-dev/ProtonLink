import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readWorkshopPreview, decodeWorkshopImages, workshopInitial, workshopRig, showWorkshopField,
  workshopCommand, executeWorkshopCommand, workshopFieldText,
} from './workshop-layout.js';

const shape=(x,y,w,h)=>({x,y,w,h});
const header=Buffer.alloc(24);
Buffer.from([137,80,78,71,13,10,26,10]).copy(header);
header.writeUInt32BE(13,8);header.write('IHDR',12);header.writeUInt32BE(410,16);header.writeUInt32BE(502,20);
const image='data:image/png;base64,'+header.toString('base64');
const vent={id:'vent',label:'Moved Vent',touch:shape(100,213,210,81),art:shape(132,225,146,54),
  route:-1,target:null,action:'vent',hold_ms:1000};
const tagged={id:'volts',rect:shape(72,159,266,27),binding:'pack_voltage',rig:'gpstar-ii',
  fg:'#86f09f',bg:'#131710',font:16,text:'Voltage',baked:false};
function fixture(){
  const path=(id,label,route,target,y)=>({id,label,route,target,action:null,hold_ms:0,
    touch:shape(100,y,210,50),art:shape(100,y,210,50)});
  return {format:'protonlink-local-layout',version:1,width:410,height:502,inputSha256:'0'.repeat(64),
    entry:0,encodedArtworkBytes:22,protectedScreens:['Field Lock','Connection'],pages:[
      {name:'Pack',id:null,image,buttons:[path('parade','Parade',1,'Parade',90)],fields:[]},
      {name:'Parade',id:'parade-page',image,buttons:[structuredClone(vent),path('back','Pack',0,'Pack',350),
          path('connection','Connection',-10,'Connection',410)],fields:[structuredClone(tagged)]},
    ]};
}
const read=doc=>readWorkshopPreview(JSON.stringify(doc));

test('accepts compiler v1 while preserving distinct visual and hit geometry',async()=>{
  const plan=read(fixture()), p=plan.pages[1];
  assert.notDeepEqual(p.buttons[0].art,p.buttons[0].touch);
  let stopped=0;
  await decodeWorkshopImages(plan,async data=>{assert.equal(data.type,'image/png');return {width:410,height:502,close(){stopped++;}}});
  assert.equal(stopped,2);
  await assert.rejects(decodeWorkshopImages(plan,async()=>({width:1,height:1,close(){}})),/Unreadable local PNG/);
});
test('rejects raw commands, weaker holds, unsafe or overlapping geometry, remote art and denied keys',()=>{
  const cases=[
    [d=>d.pages[1].buttons[0].action='/pack/vent',/typed command/],
    [d=>d.pages[1].buttons[0].hold_ms=100,/typed command/],
    [d=>d.pages[1].buttons[0].touch.x=0,/geometry/],
    [d=>d.pages[1].buttons[0].touch.w=43,/geometry/],
    [d=>d.pages[1].buttons[0].touch.y=340,/geometry/],
    [d=>d.pages[0].image='https://example.invalid/page.png',/PNG/],
    [d=>d.pages[1].buttons[1].url='https://example.invalid/',/geometry/],
    [d=>d.pages[1].fields[0].binding='unknown custom code',/display field/],
    [d=>d.pages[1].fields[0].binding='watch_voltage',/display field/],
    [d=>d.pages[0].name='Field Lock',/authored page/],
  ];
  for(const [mutate,error] of cases){const d=fixture();mutate(d);assert.throws(()=>read(d),error);}
});
test('requires every authored page reachable and a route back to stock',()=>{
  let d=fixture();
  d.pages[0].buttons[0].route=-10;
  assert.throws(()=>read(d),/no route/);
  d=fixture();d.pages[1].buttons[2].route=-11;
  assert.throws(()=>read(d),/no stock recovery/);
});
test('gates independently on lock, freshness, capability, transition and hold',()=>{
  const dormant=workshopInitial();
  assert.match(workshopCommand(vent,dormant,'unknown').reason,/Field Lock/);
  let s={...dormant,locked:false};
  assert.match(workshopCommand(vent,s,'unknown').reason,/fresh/);
  s={...s,online:true};
  assert.match(workshopCommand(vent,s,'unknown',false).reason,/not advertised/);
  assert.match(workshopCommand(vent,s,'unknown').reason,/must be on/);
  s={...s,pack:true};
  assert.match(workshopCommand(vent,{...s,firing:true},'unknown').reason,/lockout/);
  assert.equal(executeWorkshopCommand(vent,s,'unknown',true,999).state,s);
  assert.equal(executeWorkshopCommand(vent,s,'unknown',true,NaN).state,s);
  assert.equal(executeWorkshopCommand(vent,s,'unknown',true,1000).state.temperature,'Venting');
});
test('generation-only readouts use simulated fresh status; All remains visible',()=>{
  const offline=workshopInitial(),online={...offline,online:true};
  assert.equal(workshopRig(offline,'gpstar-ii'),'unknown');
  assert.equal(showWorkshopField(tagged,offline,'gpstar-ii'),false);
  assert.equal(showWorkshopField(tagged,online,'gpstar-i'),false);
  assert.equal(showWorkshopField(tagged,online,'gpstar-ii'),true);
  assert.equal(workshopFieldText(tagged,online,'gpstar-ii'),'5.14 V');
  assert.equal(showWorkshopField({...tagged,rig:'all'},offline,'unknown'),true);
  assert.equal(workshopFieldText(tagged,offline,'gpstar-ii'),'UNAVAILABLE');
});

test('Pack Temperature is intrinsically Gen II and rejects the upstream placeholder',()=>{
  const field={...tagged,binding:'pack_temperature',rig:'all'};
  const offline=workshopInitial(),online={...offline,online:true,packTempC:21.3,packTempF:70.34};
  assert.equal(showWorkshopField(field,online,'gpstar-i'),false);
  assert.equal(showWorkshopField(field,online,'unknown'),false);
  assert.equal(showWorkshopField(field,offline,'gpstar-ii'),false);
  assert.equal(showWorkshopField({...field,rig:'gpstar-i'},online,'gpstar-ii'),false);
  assert.equal(showWorkshopField(field,online,'gpstar-ii'),true);
  assert.equal(workshopFieldText(field,online,'gpstar-ii'),'21.3 °C');
  assert.equal(workshopFieldText(field,{...online,packTempC:0,packTempF:0},'gpstar-ii'),'UNAVAILABLE');
  assert.equal(workshopFieldText(field,{...online,packTempC:0,packTempF:32},'gpstar-ii'),'0.0 °C');
});
