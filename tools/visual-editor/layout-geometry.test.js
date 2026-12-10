import assert from 'node:assert/strict';
import test from 'node:test';
import './layout-geometry.js';

const g=globalThis.ProtonLinkLayout;
const r={x:100,y:160,w:120,h:80};
test('rounded safe zone differs from the device rectangle, with exact edge bounds',()=>{
  assert.equal(g.valid({x:0,y:0,w:20,h:20}),true);
  assert.equal(g.safe({x:0,y:0,w:20,h:20}),false);
  assert.equal(g.safe({x:8,y:8,w:20,h:20}),false);
  assert.equal(g.safe({x:100,y:8,w:50,h:50}),true);
  assert.equal(g.valid({x:390,y:460,w:21,h:42}),false);
  assert.equal(g.safe({x:192,y:442,w:44,h:52}),true);
});
test('every edge preserves the opposite anchor, keyboard-sized shifts and dimension limits',()=>{
  assert.deepEqual(g.resize(r,'nw',-5,-10,false),{x:95,y:150,w:125,h:90});
  assert.deepEqual(g.resize(r,'w',10,70,false),{x:110,y:160,w:110,h:80});
  assert.deepEqual(g.resize(r,'s',80,12,false),{x:100,y:160,w:120,h:92});
  assert.deepEqual(g.resize(r,'ne',15,-10,false),{x:100,y:150,w:135,h:90});
  assert.deepEqual(g.resize(r,'e',-1000,0,false),{x:100,y:160,w:12,h:80});
  assert.deepEqual(g.resize(r,'se',60,18,true),{x:100,y:160,w:180,h:120});
  assert.equal(g.valid(g.resize(r,'se',1000,1000,true)),true);
});
test('group transforms keep relative touch positions and only true intersection counts',()=>{
  const first={x:100,y:160,w:30,h:30}, second={x:130,y:190,w:30,h:30};
  const bounds=g.group([first,second]);
  assert.deepEqual(bounds,{x:100,y:160,w:60,h:60});
  assert.equal(g.overlap(first,second),false);
  assert.deepEqual(g.transform(second,bounds,{x:110,y:175,w:120,h:60}),{x:170,y:205,w:60,h:30});
  assert.deepEqual(g.move(r,-500,1000),{x:0,y:422,w:120,h:80});
});
test('near alignment beats grid and unchecked alignment falls back cleanly',()=>{
  assert.deepEqual(g.snapCoordinate([100,151],[154],5),{delta:3,guide:154});
  assert.deepEqual(g.snapCoordinate([103],[150],5),{delta:2,guide:null});
  assert.deepEqual(g.snapCoordinate([103],[],0),{delta:0,guide:null});
});
