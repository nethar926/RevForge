export const buses = ['combustion','intake','exhaust','turbo','supercharger','mechanics','gearbox','pops','cabinBoom','subBass','lifecycle'] as const;
export type Bus = typeof buses[number];
export type Strip = {gain:number; pan:number; depth:number; muted:boolean; solo:boolean};
export type ComponentMix = {version:1; firingMask:number; strips:Partial<Record<Bus,Strip>>};
export function strip(m:ComponentMix, id:Bus):Strip {
  return m.strips[id] ?? {gain:id==='subBass'||id==='supercharger'?0:1,pan:0,depth:id==='intake'?-.65:0,muted:false,solo:false};
}
export function targets(m:ComponentMix) {
  const solo=buses.some(id=>strip(m,id).solo);
  const values=new Float32Array(buses.length*3);
  buses.forEach((id,i)=>{
    const s=strip(m,id);
    const g=s.muted||(solo&&!s.solo)?0:Math.max(0,Math.min(id==='subBass'?1:2,s.gain));
    const pan=Math.max(-1,Math.min(1,s.pan));
    values.set([g*Math.sqrt(1-pan),g*Math.sqrt(1+pan),Math.max(-1,Math.min(1,s.depth))],3*i);
  });
  return {type:'mix-v1',values,mask:m.firingMask&4095};
}
