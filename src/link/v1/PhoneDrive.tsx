import {useEffect,useRef,useState,type ComponentProps} from 'react';
import {ForgePage} from '../../forge/ForgePage';
import {Fusion,type Sample,type V} from './telemetry';

function vector(a:DeviceMotionEventAcceleration|null):V|null{
  return !a||a.x===null||a.y===null||a.z===null?null:[a.x,a.y,a.z];
}

export default function PhoneDrive(props:ComponentProps<typeof ForgePage>){
  const {gps,audio,onGpsEnabled}=props;
  const {stop}=audio;
  const fusion=useRef(new Fusion());
  const frame=useRef<{at:number;sample:Sample}|null>(null);
  const [allowed,allow]=useState(false);
  const [status,setStatus]=useState('GPS only');
  const active=audio.running&&allowed;
  async function enable(){
    if(!window.DeviceMotionEvent)return;
    try{
      const motion=DeviceMotionEvent as typeof DeviceMotionEvent & {requestPermission?:()=>Promise<string>};
      const result=await motion.requestPermission?.();
      allow(!result||result==='granted');
    }catch{allow(false)}
  }
  useEffect(()=>{
    if(active&&gps.status==='live'&&gps.timestamp!==null&&Date.now()-gps.timestamp<3000)
      fusion.current.fix(gps.mph/2.236936,performance.now());
  },[active,gps.status,gps.timestamp,gps.mph]);
  useEffect(()=>{
    if(!active)return;
    const sensor=fusion.current;
    let count=0, since=performance.now();
    const motion=(e:DeviceMotionEvent)=>{
      const total=vector(e.accelerationIncludingGravity),r=e.rotationRate;
      if(!total||document.hidden)return;
      const at=performance.now();
      const sample=sensor.sample(at,total,vector(e.acceleration),[r?.beta??0,r?.gamma??0,r?.alpha??0]);
      if(!sample)return;
      count++;
      if(sensor.calibrated)frame.current={at,sample};
    };
    const timer=setInterval(()=>{
      const now=performance.now();
      setStatus(!count?'GPS only':sensor.calibrated?'Motion + GPS · '+Math.round(count*1000/(now-since))+' Hz':'Calibrating · start from rest');
      since=now;count=0;
    },1000);
    window.addEventListener('devicemotion',motion);
    return ()=>{window.removeEventListener('devicemotion',motion);clearInterval(timer);frame.current=null;sensor.reset()};
  },[active]);
  useEffect(()=>{
    if(!audio.running||!navigator.wakeLock)return;
    let dead=false,lock:WakeLockSentinel|undefined;
    const wake=async()=>{
      if(document.hidden)return;
      try{
        const next=await navigator.wakeLock.request('screen');
        if(dead)void next.release();else lock=next;
      }catch{/* optional */}
    };
    void wake();
    document.addEventListener('visibilitychange',wake);
    return ()=>{dead=true;document.removeEventListener('visibilitychange',wake);void lock?.release()};
  },[audio.running]);
  useEffect(()=>()=>{onGpsEnabled(false);stop()},[onGpsEnabled,stop]);
  return <ForgePage {...props} phone={{
    enable,status:active?status:'GPS only',
    reset(){fusion.current.reset();frame.current=null},
    read(now){const f=frame.current;return active&&f&&now-f.at<250?f.sample:undefined}
  }}/>;
}
