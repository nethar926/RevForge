import {mkdirSync,writeFileSync} from 'node:fs';
import {OfflineAudioContext,AudioWorkletNode} from 'node-web-audio-api';
import {createBeatboxEngine} from '../src/audio/beatbox/index.ts';
import {strip,buses} from '../src/audio/beatbox/components.ts';
import {master,wav16} from '../tests/beatbox-render.mjs';
globalThis.AudioWorkletNode ??= AudioWorkletNode;
const out=process.argv[2]||'auditions';
mkdirSync(out,{recursive:true});
for(const id of ['mix',...buses]){
  const mix={version:1,firingMask:0,strips:{}};
  if(id!=='mix') mix.strips[id]={...strip(mix,id),solo:true,gain:1};
  const ctx=new OfflineAudioContext(2,44100*15,44100);
  const e=await createBeatboxEngine(ctx,ctx.destination,'turbo-i6',{seed:1234,pops:1,mix});
  e.start(0);
  const points=[[0,760,0,0],[2,760,0,0],[2.08,940,.78,0],[2.85,3700,.6,0],[3,3500,0,0],[4,950,0,0],[4.1,1050,1,2],[7,6600,1,60],[7.12,4250,.92,61],[9.4,6700,1,104],[9.48,6650,0,104],[12,3100,0,84],[13.3,760,0,0],[14,760,0,0],[14.6,0,0,0]];
  for(let k=1;k<points.length;k++){
    const a=points[k-1],b=points[k];
    for(let t=a[0];t<b[0];t+=.01){
      const at=i=>a[i]+(b[i]-a[i])*(t-a[0])/(b[0]-a[0]);
      e.update({rpm:at(1),throttle:at(2),speed:at(3),shifting:t>=7&&t<7.12},t);
    }
  }
  e.stop(14);
  const buf=await ctx.startRendering();
  const m=master(buf,-19);
  console.log(id,m.rawLufs,m.lufs,m.peak);
  if(!Number.isFinite(m.rawLufs)) throw Error('Silent or invalid stem '+id);
  writeFileSync(out+'/'+id+'.wav',wav16(m.chs));
  e.dispose();
}
