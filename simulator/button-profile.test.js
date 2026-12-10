import test from 'node:test';
import assert from 'node:assert/strict';
import {parseButtonProfile, decodeProfilePictures, buttonAction} from './button-profile.js';
const raw=(...buttons)=>JSON.stringify({format:'protonlink-button-profile',version:1,buttons});
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

test('portable buttons contain stable slots and reviewed typed actions only',()=>{
  const parsed=parseButtonProfile(raw({slot:'music.next',action:'start',picture:image},{slot:'stream.slime',action:'previous'}));
  assert.deepEqual(parsed.get('music.next'),{action:'start',picture:image});
  assert.deepEqual(buttonAction('start',{}),{label:'Start pack',quick:'on'});
  assert.deepEqual(buttonAction('play_pause',{playing:true}).intent,{type:'pause'});
  assert.deepEqual(buttonAction('mute_toggle',{}),
    {label:'Toggle mute',intent:{type:'mute'},observedField:'muted'});
  assert.deepEqual(buttonAction('repeat_toggle',{}).intent,{type:'loop'});
  assert.deepEqual(buttonAction('shuffle_toggle',{}).intent,{type:'shuffle'});
  for(const year of ['1984','1989','2021','2024'])
    assert.deepEqual(buttonAction('sound_theme_'+year,{}).intent,{type:'theme',value:year});
  assert.equal(buttonAction('sound_theme_2001',{}),null);
  assert.deepEqual(buttonAction('volume_music_down',{}),
    {label:'Lower music volume',volume:{channel:'music',delta:-5}});
  assert.equal(buttonAction('volume_invalid_up',{}),null);
  assert.deepEqual(buttonAction('stream_slime',{}),{label:'Select Slime stream',quick:'stream:Slime'});
});
test('reject routes, repeated slots, geometry, reserved actions and outside imagery',()=>{
  for(const buttons of [
    [{slot:'music.next',action:'https://example.invalid'}],
    [{slot:'music.next',action:'connect'}],
    [{slot:'music.next',action:'__proto__'}],
    [{slot:'__proto__',action:'start'}],
    [{slot:'field-lock.unlock',action:'start'}],
    [{slot:'music.next',rect:[0,0,400,400],action:'start'}],
    [{slot:'music.next',picture:'https://example.invalid/a.png'}],
    [{slot:'music.next',action:'next',fit:'cover'}],
    [{slot:'music.next',action:'next',fit:'stretch'}],
    [{slot:'music.next',picture:'data:image/png;base64,iVBORw0KGgoAAAA'}],
    [{slot:'music.next',action:'next'},{slot:'music.next',action:'start'}],
    [{slot:'music.next'}],
  ]) assert.throws(()=>parseButtonProfile(raw(...buttons)),/button|GPStar/i);
  assert.throws(()=>parseButtonProfile(JSON.stringify({format:'protonlink-button-profile',version:2,buttons:[]})),/Unsupported/);
});

test('workshop envelope uses reviewed button payload, not embedded editor actions',()=>{
  const project={version:1,width:410,height:502,screens:[{name:'Pack',els:[{action:'raw'}]}]};
  const bundle={format:'protonlink-workshop',version:1,project,
    buttonProfile:JSON.parse(raw({slot:'music.music_stop',action:'next'}))};
  assert.equal(parseButtonProfile(JSON.stringify(bundle)).get('music.music_stop').action,'next');
  assert.throws(()=>parseButtonProfile(JSON.stringify({...bundle,version:2})),/workshop bundle/);
  assert.throws(()=>parseButtonProfile(JSON.stringify({...bundle,host:'http://rig.local'})),/workshop bundle/);
  bundle.buttonProfile.buttons[0].action='/pack/off';
  assert.throws(()=>parseButtonProfile(JSON.stringify(bundle)),/GPStar/);
});

test('validates each embedded image once and releases decoded bitmaps',async()=>{
  const map=parseButtonProfile(raw({slot:'music.next',picture:image},{slot:'stream.slime',picture:image}));
  let calls=0,closed=0;
  await decodeProfilePictures(map,async blob=>{
    assert.equal(blob.type,'image/png');
    assert.ok(blob.size>33);
    calls++;
    return {width:1,height:1,close:()=>closed++};
  });
  assert.equal(calls,1);
  assert.equal(closed,1);
  await assert.rejects(decodeProfilePictures(map,async()=>({width:411,height:1,close:()=>closed++})),/music.next/);
  assert.equal(closed,2);
});
