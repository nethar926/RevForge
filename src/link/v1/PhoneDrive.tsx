import {useEffect,useRef,useState,type ComponentProps} from 'react';
import type {ForgePage} from '../../forge/ForgePage';
import {BUILTIN_PATCHES,mphToSpeed} from '../../audio';
import {drivetrainFor,sceneForId} from '../../forge/catalog';
import {createSimulation,stepSimulation,wheelRpm,clamp} from '../../forge/simulation';
import {leadMs,projectedSpeed} from './latency';
import './phone.css';
import {Fusion,type Sample,type V} from './telemetry';

function vector(a:DeviceMotionEventAcceleration|null):V|null{
  return !a||a.x===null||a.y===null||a.z===null?null:[a.x,a.y,a.z];
}

export default function PhoneDrive(props:Pick<ComponentProps<typeof ForgePage>,'audio'|'gps'|'userPatches'|'onGpsEnabled'>){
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
  const [manual,setManual]=useState<number|null>(null);
  const [estimate,setEstimate]=useState(0);
  const {running,context,getPatch,setDriving,engineId}=audio;
  const current=useRef({gps,manual,active});
  useEffect(()=>{current.current={gps,manual,active}},[gps,manual,active]);
  useEffect(()=>{
    if(!running)return;
    const config=drivetrainFor(getPatch(),sceneForId('road-66'));
    const state=createSimulation(config);
    let prev=performance.now(),handle=0,checked=-Infinity,output=0;
    const tick=(now:number)=>{
      const data=current.current;
      if(now-checked>500){
        checked=now;
        output=context.current?.outputLatency??0;
        setEstimate(Math.round(leadMs(output,null)));
      }
      const fresh=data.gps.status==='live'&&data.gps.timestamp!==null&&Date.now()-data.gps.timestamp<3500;
      const f=frame.current;
      const sensor=fresh&&data.active&&f&&now-f.at<200?f.sample:undefined;
      const speed=sensor?.speed??(fresh?data.gps.mph/2.236936:null);
      stepSimulation(state,config,(now-prev)/1000,{source:'gps',mode:'auto',pedal:0,brake:false,shift:0,gpsSpeed:speed});
      prev=now;
      const lead=leadMs(output,data.manual);
      const v=sensor?projectedSpeed(sensor.speed,sensor.longitudinal,sensor.jerk,lead):state.speedMps;
      const delta=sensor&&!state.shifting?wheelRpm(v,config,state.gear)-wheelRpm(sensor.speed,config,state.gear):0;
      const rpm=clamp(state.rpm+delta,config.idleRpm,config.redline);
      setDriving({speed:mphToSpeed(v*2.236936),rpm,rpmNorm:clamp((rpm-config.idleRpm)/(config.redline-config.idleRpm),0,1),
        throttle:(sensor?.pedal??state.load)*(state.shifting?.3:1),load:sensor?clamp(sensor.longitudinal/4,-1,1):state.load,
        shifting:state.shifting,overrun:state.overrun,acceleration:sensor?.longitudinal??state.accel});
      handle=requestAnimationFrame(tick);
    };
    handle=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(handle);
  },[running,context,getPatch,setDriving,engineId]);
  const locked=running||audio.starting||audio.paused;
  const choices=[...BUILTIN_PATCHES,...props.userPatches];
  const end=()=>{stop();onGpsEnabled(false);frame.current=null;setEstimate(0)};
  return <main className="phone-lab">
    <small>REVFORGE / PHONE AUDIO</small>
    <h1>Engine sound</h1>
    <p>Choose your Bluetooth speaker in the phone’s audio settings. Keep this page visible.</p>
    <label>Sound pack<select disabled={locked} value={engineId} onChange={e=>{
      const patch=choices.find(p=>p.id===e.target.value);
      if(patch)audio.loadPatch(patch);
    }}>{choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <button disabled={audio.starting} onClick={()=>{
      if(audio.paused){void audio.resume();return}
      if(running){end();return}
      void enable();onGpsEnabled(true);void audio.start();
    }}>{audio.paused?'Resume sound':audio.starting?'Starting…':running?'Stop sound':'Start sound'}</button>
    {audio.paused&&<button onClick={end}>Stop sound</button>}
    <p role="status">{audio.error||(!locked?'Ready · standalone':gps.status!=='live'?'GPS · '+gps.status:active?status:'GPS only')}</p>
    <label>Bluetooth compensation<select disabled={locked} value={manual===null?'auto':'manual'}
      onChange={e=>setManual(e.target.value==='auto'?null:manual??150)}>
      <option value="auto">Automatic</option><option value="manual">Manual</option></select></label>
    {manual!==null&&<label>Prediction · {manual} ms<input disabled={locked} type="range" min="0" max="350" step="10" value={manual}
      onChange={e=>setManual(e.target.valueAsNumber)}/></label>}
    <p>{manual===null&&running?(estimate?'Output estimate · '+estimate+' ms':'Delay unavailable · manual adjustment available when stopped'):'Adjust while parked. Prediction helps steady acceleration and braking once motion is calibrated.'}</p>
    {active&&<button disabled={gps.status!=='live'||gps.mph>.5} onClick={()=>{fusion.current.reset();frame.current=null}}>Re-zero mount</button>}
    {!locked&&<a href="#/sensor-test">Test mount and sensors</a>}
  </main>;
}
