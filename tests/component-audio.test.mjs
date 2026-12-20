import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OfflineAudioContext,AudioWorkletNode} from 'node-web-audio-api';
import {createBeatboxEngine} from '../src/audio/beatbox/index.ts';
globalThis.AudioWorkletNode??=AudioWorkletNode;
test('standalone worklets mirror production files',()=>{
  for(const path of ['beatbox/beatbox-processor.js','worklets/pulse-engine-processor.js']){
    const code=readFileSync('src/audio/'+path,'utf8');
    assert.equal(code,readFileSync('public/worklets/'+path.split('/')[1],'utf8'));
    assert.doesNotMatch(code,/^\s*import\b/m);
  }
});
async function render(firingMask,muted=false){
  const ctx=new OfflineAudioContext(2,44100,44100);
  const engine=await createBeatboxEngine(ctx,ctx.destination,'crossplane-v8',{seed:99,
    mix:{version:1,firingMask,strips:{combustion:{gain:1,pan:0,depth:0,solo:true,muted}}}});
  engine.update({rpm:900,throttle:.13});engine.start();
  const data=(await ctx.startRendering()).getChannelData(0).slice(22050);
  engine.dispose();return data;
}
test('a missing firing event changes normalized pulse shape, solo + mute is silent',async()=>{
  const a=await render(0),b=await render(1),c=await render(0,true);
  const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
  assert.ok(dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b))<.99);
  assert.ok(dot(c,c)<1e-12);
});
