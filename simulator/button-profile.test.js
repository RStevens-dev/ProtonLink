import test from 'node:test';
import assert from 'node:assert/strict';
import {parseButtonProfile, buttonAction} from './button-profile.js';
const raw=(...buttons)=>JSON.stringify({format:'protonlink-button-profile',version:1,buttons});
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';

test('portable buttons contain stable slots and reviewed typed actions only',()=>{
  const parsed=parseButtonProfile(raw({slot:'music.next',action:'start',picture:image},{slot:'stream.slime',action:'previous'}));
  assert.deepEqual(parsed.get('music.next'),{action:'start',picture:image});
  assert.deepEqual(buttonAction('start',{}),{label:'Start pack',quick:'on'});
  assert.deepEqual(buttonAction('play_pause',{playing:true}).intent,{type:'pause'});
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
    [{slot:'music.next',picture:'data:image/png;base64,iVBORw0KGgoAAAA'}],
    [{slot:'music.next',action:'next'},{slot:'music.next',action:'start'}],
    [{slot:'music.next'}],
  ]) assert.throws(()=>parseButtonProfile(raw(...buttons)),/button|GPStar/i);
  assert.throws(()=>parseButtonProfile(JSON.stringify({format:'protonlink-button-profile',version:2,buttons:[]})),/Unsupported/);
});
