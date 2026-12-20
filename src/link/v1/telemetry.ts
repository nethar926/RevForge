import type {DrivingInput} from '../../audio/types.ts';

export type V=[number,number,number];
export interface WheelData {speed:number; pedal:number; powerKW:number; gear:number; at:number}
export type WheelReader=()=>WheelData|undefined;
export interface Sample {
  seq:number; speed:number; longitudinal:number; lateral:number; yaw:number; jerk:number;
  pedal:number; reverse:boolean;
}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(a:V):V=>{const n=Math.hypot(...a)||1;return [a[0]/n,a[1]/n,a[2]/n]};
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

// Wire units are SI except yaw (degrees/s). Fixed tuple never serializes the source object.
export function encode(s:Sample){
  return JSON.stringify([1,s.seq,s.speed,s.longitudinal,s.lateral,s.yaw,s.jerk,s.pedal,Number(s.reverse)]);
}
export function decode(raw:string):Sample|null{
  if(raw.length>256)return null;
  try{
    const a=JSON.parse(raw);
    if(!Array.isArray(a)||a.length!==9||!a.every(Number.isFinite))return null;
    const [v,seq,speed,longitudinal,lateral,yaw,jerk,pedal,r]=a;
    if(v!==1||!Number.isSafeInteger(seq)||seq<0||speed<0||speed>120||Math.abs(longitudinal)>20||
      Math.abs(lateral)>20||Math.abs(yaw)>720||Math.abs(jerk)>200||pedal<0||pedal>1||(r!==0&&r!==1))return null;
    return {seq,speed,longitudinal,lateral,yaw,jerk,pedal,reverse:r===1};
  }catch{return null}
}
export function driving(s:Sample):DrivingInput{
  return {speed:clamp(s.speed/53.6448,0,1),throttle:s.pedal,load:clamp(s.longitudinal/4,-1,1),
    acceleration:s.longitudinal,reverse:s.reverse};
}

export class Fusion {
  private gravity?:V;
  private forward?:V;
  private pull:V=[0,0,0];
  private fixAt=-Infinity;
  private fixSpeed=0;
  private speed=0;
  private last=-Infinity;
  private accel=0;
  private seq=0;
  private wheel?:WheelReader;
  constructor(wheel?:WheelReader){this.wheel=wheel}
  get calibrated(){return !!this.forward}
  reset(){this.gravity=this.forward=undefined;this.pull=[0,0,0];this.accel=0}
  fix(speed:number,now:number){
    if(!Number.isFinite(speed)||speed<0||speed>120||now<=this.fixAt)return;
    const fresh=now-this.fixAt<3000;
    if(fresh&&!this.forward&&this.gravity&&speed-this.fixSpeed>.8&&Math.hypot(...this.pull)>.45)
      this.forward=unit(this.pull);
    this.pull=[0,0,0];
    this.speed=fresh?this.speed+.68*(speed-this.speed):speed;
    this.fixAt=now;this.fixSpeed=speed;
  }
  sample(now:number,total:V,linear:V|null,rotation:V):Sample|null{
    if(![now,...total,...(linear??[]),...rotation].every(Number.isFinite)||now-this.last<16.6)return null;
    const dt=clamp((now-this.last)/1000,.001,.08);
    this.last=now;
    const wheel=this.wheel?.();
    const direct=wheel&&now>=wheel.at&&now-wheel.at<300&&[wheel.speed,wheel.gear,wheel.pedal].every(Number.isFinite);
    if(!direct&&now-this.fixAt>3000)return null;
    if(!this.gravity&&this.speed<.6&&Math.abs(Math.hypot(...total)-9.81)<.55)this.gravity=unit(total);
    const g=this.gravity;
    const yaw=g?dot(rotation,g):0;
    const v=linear??total;
    const planar=g?cross(g,cross(v,g)):[0,0,0] as V;
    if(!this.forward&&Math.abs(yaw)<8&&Math.hypot(...planar)>.35)
      for(let i=0;i<3;i++)this.pull[i]+=planar[i]*dt;
    const f=this.forward;
    const old=this.accel;
    this.accel+=((f?clamp(dot(planar,f),-20,20):0)-old)*(1-Math.exp(-dt/.11));
    const lateral=g&&f?clamp(dot(planar,cross(g,f)),-20,20):0;
    this.speed=direct?clamp(wheel.speed,0,120):clamp(this.speed+dt*this.accel,0,120);
    return {seq:++this.seq,speed:this.speed,longitudinal:this.accel,lateral,yaw:clamp(yaw,-720,720),
      jerk:clamp((this.accel-old)/dt,-200,200),pedal:clamp(direct?wheel.pedal:this.accel/4,0,1),
      reverse:!!direct&&wheel.gear<0};
  }
}

export class Receiver {
  private last?:Sample;
  private received=-Infinity;
  accept(raw:string,now:number){
    const s=decode(raw);
    if(!s||s.seq<=(this.last?.seq??-1))return false;
    this.last=s;this.received=now;return true;
  }
  read(now:number,car:DrivingInput){
    const age=now-this.received;
    if(!this.last||age>=1250)return {badge:'CAR GPS',input:car};
    const phone=driving(this.last);
    if(age<=350)return {badge:'PHONE',input:phone};
    const k=(age-350)/900;
    const blend=(a=0,b=0)=>a+(b-a)*k;
    return {badge:'PHONE LOST',input:{...car,speed:blend(phone.speed,car.speed),
      throttle:blend(phone.throttle,car.throttle),load:blend(phone.load,car.load),
      acceleration:blend(phone.acceleration,car.acceleration)}};
  }
}
