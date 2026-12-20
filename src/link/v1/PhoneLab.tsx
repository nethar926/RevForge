import {useEffect,useRef,useState} from 'react';
import {Fusion,driving,type V} from './telemetry';
import {createBeatboxEngine,type BeatboxEngine} from '../../audio/beatbox';
import {createMasterBus,PlaybackSession} from '../../audio/playbackSession';
import './phone.css';

type PermissionMotion=typeof DeviceMotionEvent & {requestPermission?:()=>Promise<string>};
function vector(v:DeviceMotionEventAcceleration|null):V|null {
  return !v||v.x===null||v.y===null||v.z===null?null:[v.x,v.y,v.z];
}
export default function PhoneLab(){
  const fusion=useRef(new Fusion());
  const stop=useRef<(()=>void)|null>(null);
  const session=useRef<PlaybackSession|null>(null);
  const [active,setActive]=useState(false);
  const [status,report]=useState('Ready for a stationary setup');
  const [stats,setStats]=useState('— Hz');
  useEffect(()=>()=>stop.current?.(),[]);
  async function start(){
    if(stop.current)return;
    if(!navigator.geolocation||!window.DeviceMotionEvent){report('Motion and location are required. Open over HTTPS.');return}
    setActive(true);
    report('Waiting for location and motion');
    const sensor=new Fusion();
    fusion.current=sensor;
    let ctx:AudioContext|undefined, engine:BeatboxEngine|undefined, watch:number|undefined;
    let lock:WakeLockSentinel|undefined, dead=false, count=0, since=performance.now(), last=0;
    const playback=new PlaybackSession();
    session.current=playback;
    const wake=async()=>{
      if(dead||document.hidden||!navigator.wakeLock||lock&&!lock.released)return;
      try{const next=await navigator.wakeLock.request('screen');if(dead)void next.release();else lock=next}catch{/* optional */}
    };
    const motion=(e:DeviceMotionEvent)=>{
      const a=vector(e.accelerationIncludingGravity),r=e.rotationRate;
      if(!a)return;
      const now=performance.now();
      const s=sensor.sample(now,a,vector(e.acceleration),[r?.beta??0,r?.gamma??0,r?.alpha??0]);
      if(!s)return;
      last=now;count++;
      const d=driving(s);
      engine?.update({speed:s.speed*3.6,throttle:d.throttle,rpm:770+Math.min(5800,s.speed*125+d.throttle*1350)});
      if(now-since>=1000){
        setStats(Math.round(1000*count/(now-since))+' Hz · '+s.longitudinal.toFixed(1)+' m/s²');
        report(sensor.calibrated?'Forward axis set':'Keep still, then accelerate straight to calibrate');
        count=0;since=now;
      }
    };
    const timer=window.setInterval(()=>{
      if(performance.now()-last>1100){
        engine?.update({rpm:770,throttle:0,speed:0});
        setStats('— Hz');
        if(last)report('Signal lost · returning to idle');
      }
    },400);
    stop.current=()=>{
      dead=true;stop.current=null;session.current=null;
      clearInterval(timer);
      window.removeEventListener('devicemotion',motion);
      document.removeEventListener('visibilitychange',wake);
      if(watch!==undefined)navigator.geolocation.clearWatch(watch);
      void lock?.release();
      playback.detach();engine?.dispose();void ctx?.close();
      setActive(false);setStats('— Hz');report('Stopped');
    };
    try{
      const permission=(DeviceMotionEvent as PermissionMotion).requestPermission?.();
      ctx=new AudioContext();
      const [granted]=await Promise.all([permission,ctx.resume()]);
      if(dead)return;
      if(granted&&granted!=='granted')throw Error('Motion permission denied');
      const bus=createMasterBus(ctx);
      playback.attach(ctx,bus);
      engine=await createBeatboxEngine(ctx,bus.input,'turbo-i6',{volumeDb:-8});
      if(dead){engine.dispose();return}
      engine.start();engine.update({rpm:770,throttle:0});playback.markRunning();bus.rampIn();
      void wake();
      document.addEventListener('visibilitychange',wake);
      window.addEventListener('devicemotion',motion);
      const fix=(p:GeolocationPosition)=>{
        if(!dead&&p.coords.speed!==null&&Date.now()-p.timestamp<3000)sensor.fix(p.coords.speed,performance.now());
      };
      const options={enableHighAccuracy:true,maximumAge:0,timeout:5000};
      const begin=()=>{
        if(dead)return;
        watch=navigator.geolocation.watchPosition(fix,()=>{if(!dead)report('Location unavailable · check permissions')},options);
      };
      navigator.geolocation.getCurrentPosition(p=>{fix(p);begin()},begin,options);
    }catch(e){if(!dead){stop.current?.();report(String(e))}}
  }
  return <main className="phone-lab">
    <small>REVFORGE / COMPANION</small>
    <h1>Drive with your phone</h1>
    {!active&&<a href="#/phone">Open standalone cockpit</a>}
    <p>Use the full cockpit and engine library without a second screen. Select Bluetooth in your phone’s audio settings and keep the app visible.</p>
    <h2>Sensor test</h2>
    <p>Check your mount and motion response with the inline six.</p>
    <output>{stats}</output><p role="status">{status}</p>
    <button onClick={()=>active?stop.current?.():void start()}>{active?'Stop audio and sensors':'Start audio and sensors'}</button>
    {active&&<><button onClick={()=>{fusion.current.reset();report('Re-zeroing · keep still')}}>Re-zero mount</button>
      <button onClick={()=>void session.current?.resume()}>Resume audio</button></>}
    <p>Set up while parked. No car connection in this test. Location stays on this device.</p>
    <a href="#/drive">Browser cockpit</a>
  </main>;
}
