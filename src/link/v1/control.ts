import type {Bus,Strip} from '../../audio/beatbox/components.ts';
import type {EngineDiag,EnginePatch} from '../../audio/types.ts';

// Reliable peer channel only. Never use the discovery transport for commands or patches.
export type Control =
  | {type:'ping'|'pong'; token:number}
  | {type:'output'; mode:'car'|'phone'}
  | {type:'pack'; id:string}
  | {type:'mixer'; bus:Bus; strip:Strip}
  | {type:'patch'; patch:EnginePatch}
  | {type:'shift'; direction:-1|1}
  | {type:'rev'; pedal:number}
  | {type:'cue'; cue:'horn'|'warning'}
  | {type:'state'; pack:string; muted:boolean; gain:number; envelope:number; rpm:number;
     diag:Pick<EngineDiag,'contextState'|'iceMode'|'running'>};
export type ReliableFrame={version:1;seq:number;command:Control};

// Apply to a decoded, authenticated peer message after payload validation.
export function permitted(command:Control,parked:boolean,passenger:boolean){
  switch(command.type){
    case 'ping':case 'pong':case 'state':return true;
    case 'patch':case 'mixer':case 'rev':return parked;
    default:return parked||passenger;
  }
}
