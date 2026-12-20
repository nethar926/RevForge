import {useState} from 'react';
import {buses,strip,type Bus,type Strip} from '../audio/beatbox/components';
import {BEATBOX_ENGINES,getBeatboxEngine} from '../audio/beatbox/engines';
import type {EnginePatch} from '../audio/types';
import {CarSoundMap} from './CarSoundMap';

export function ComponentMixer({patch,onChange}:{patch:EnginePatch;onChange:(p:EnginePatch)=>void}){
  const [id,select]=useState<Bus>('combustion');
  const mix=patch.components;
  const change=(components:EnginePatch['components'])=>onChange({...patch,components});
  if(!mix)return <button style={{minHeight:48}} onClick={()=>change({version:1,engine:'turbo-i6',strips:{},firingMask:0})}>Use component engine</button>;
  const info=getBeatboxEngine(mix.engine);
  const s=strip(mix,id);
  const edit=(delta:Partial<Strip>)=>change({...mix,strips:{...mix.strips,[id]:{...s,...delta}}});
  return <section className="component-engine">
    <h3>Component engine</h3>
    <p>Park to edit. Your previous voice and layers are preserved while this engine plays.</p>
    <label>Engine<select value={mix.engine} onChange={e=>{
      const engine=getBeatboxEngine(e.target.value);
      if(engine)change({...mix,engine:engine.id,firingMask:0});
    }}>{BEATBOX_ENGINES.filter(v=>v.voice).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
    <fieldset><legend>Active firing slots</legend>{info?.voice?.fire.map((_,i)=>
      <button key={i} aria-pressed={!(mix.firingMask&(1<<i))} onClick={()=>change({...mix,firingMask:mix.firingMask^(1<<i)})}>{i+1} {mix.firingMask&(1<<i)?'off':'on'}</button>)}</fieldset>
    <label>Component<select value={id} onChange={e=>select(e.target.value as Bus)}>{buses.map(k=>
      <option key={k} value={k}>{k} {mix.strips[k]?.solo?'· solo':''} {mix.strips[k]?.muted?'· muted':''}</option>)}</select></label>
    {id==='turbo'&&!info?.voice?.turbo&&<p>Choose the turbo inline six for this channel.</p>}
    {(['muted','solo'] as const).map(k=><button key={k} aria-pressed={s[k]} onClick={()=>edit({[k]:!s[k]})}>{k==='muted'?'Mute':'Solo'} {s[k]?'on':'off'}</button>)}
    {(['gain','pan','depth'] as const).map(k=><label key={k}>{k} · {Math.round(s[k]*100)}%
      <input type="range" min={k==='gain'?0:-1} max={k==='gain'&&id!=='subBass'?2:1} step=".01" value={s[k]} onChange={e=>edit({[k]:e.target.valueAsNumber})}/></label>)}
    <CarSoundMap layers={[]} selected="main" mainName={id} mainPan={s.pan} mainDepth={s.depth} onSelect={()=>{}} onMove={(_,pan,depth)=>edit({pan,depth})}/>
    <button onClick={()=>change(undefined)}>Restore previous voice</button>
  </section>;
}
