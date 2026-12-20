// A manual setting is the total desired prediction window, never added twice.
export function leadMs(outputSeconds:number|undefined,manual:number|null){
  const ms=manual??((outputSeconds??0)*1000);
  return Number.isFinite(ms)?Math.max(0,Math.min(350,ms)):0;
}

// Only sustained motion can be extrapolated. Never predict ignition, shifts or one-shot cues.
export function projectedSpeed(speed:number,acceleration:number,jerk:number,ms:number){
  if(speed<.5||!Number.isFinite(acceleration)||!Number.isFinite(jerk))return speed;
  const confidence=Math.max(0,1-Math.abs(jerk)/20);
  const delta=acceleration*leadMs(0,ms)*.001*confidence;
  return Math.max(0,speed+Math.max(-1.5,Math.min(1.5,delta)));
}
