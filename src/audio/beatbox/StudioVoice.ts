import {createBeatboxEngine,getBeatboxEngine,type BeatboxEngine} from './index.ts';
import type {DrivingInput,EnginePatch} from '../types.ts';

// Crossfade the complete legacy mix, including auxiliary character effects, so solo is absolute.
export class StudioVoice {
  private voice?:BeatboxEngine;
  private patch?:EnginePatch['components'];
  private generation=0;
  private active=false;
  private drive:DrivingInput={speed:0,throttle:0};
  private bypass:GainNode;
  private destination:GainNode;
  error?:string;
  constructor(legacy:AudioNode,destination:GainNode){
    this.destination=destination;
    this.bypass=destination.context.createGain();
    legacy.connect(this.bypass).connect(destination);
  }
  configure(p:EnginePatch){
    this.patch=p.kind==='ice'&&p.components?.version===1?p.components:undefined;
    if(this.active) void this.sync();
  }
  start(){this.active=true;return this.sync()}
  stop(){this.engaged=false;this.active=false;this.generation++;this.voice?.stop()}
  dispose(){this.stop();this.voice?.dispose();this.bypass.disconnect()}
  get settings(){return this.patch}
  update(d:DrivingInput){
    this.drive=d;
    const v=this.voice;
    if(!v)return;
    const {idleRpm,redline}=v.info;
    v.update({rpm:d.rpm??idleRpm+(d.rpmNorm??d.speed)*(redline-idleRpm),
      throttle:d.throttle,speed:d.speed*193.12,shifting:!!d.shifting});
  }
  private async sync(){
    const gen=++this.generation, ctx=this.destination.context;
    const patch=this.patch;
    const info=patch&&getBeatboxEngine(patch.engine);
    if(!patch||!info?.voice){
      this.engaged=false;this.voice?.stop();
      this.bypass.gain.setTargetAtTime(1,ctx.currentTime,.015);
      return;
    }
    try{
      if(!this.voice){
        const v=await createBeatboxEngine(ctx,this.destination,info.id,{mix:patch,pops:.72});
        if(gen!==this.generation){v.dispose();return}
        this.voice=v;
      }else if(this.voice.id!==info.id) await this.voice.setEngine(info.id);
      if(gen!==this.generation)return;
      this.voice.setMix(patch);
      this.update(this.drive);
      if(!this.engaged){this.voice.start();this.engaged=true}
      this.error=undefined;
      this.bypass.gain.setTargetAtTime(0,ctx.currentTime,.015);
    }catch(e){
      if(gen!==this.generation)return;
      this.error=String(e);
      this.voice?.stop();this.engaged=false;
      this.bypass.gain.setTargetAtTime(1,ctx.currentTime,.015);
    }
  }
  private engaged=false;
}
