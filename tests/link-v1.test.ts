import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Fusion,Receiver,encode,decode,type V} from '../src/link/v1/telemetry.ts';

test('wire serializer never forwards extension fields, coordinates or nested GPS objects',()=>{
  const source={seq:1,speed:5,longitudinal:0,lateral:0,yaw:0,jerk:0,pedal:0,reverse:false,
    lat:44.666,lon:-121.445,coords:{latitude:44.666,longitude:-121.445},name:'private'};
  assert.equal(encode(source),'[1,1,5,0,0,0,0,0,0]');
  for(const bad of [JSON.stringify(source),'[1,1,5,0,0,0,0,0,0,44.666]','[1,1,5,0,0,0,0,null,0]','[2,1,5,0,0,0,0,0,0]','{'])
    assert.equal(decode(bad),null);
});
test('mounted phone uses a confirmed forward pull, bridges briefly, then drops stale fixes',()=>{
  for(const g of [[0,0,9.81],[0,9.81,0],[0,6.94,6.94]] as V[]){
    const f=new Fusion(),zero:V=[0,0,0];
    f.fix(0,0);f.sample(0,g,zero,zero);
    let count=0;
    for(let t=1;t<=1000;t++)if(f.sample(t,g,[2,0,0],zero))count++;
    assert.ok(count>=20&&count<=60);
    f.fix(2,1000);
    assert.ok(f.calibrated);
    for(let t=1020;t<2000;t+=20)f.sample(t,g,[2,0,0],zero);
    const frame=f.sample(2000,g,[2,0,0],zero)!;
    assert.ok(frame.longitudinal>1.95&&frame.speed>2);
    assert.equal(f.sample(4001,g,zero,zero),null);
    f.reset();assert.ok(!f.calibrated);
  }
});
test('fresh wheel data wins, duplicates rejected, car recovers smoothly',()=>{
  const f=new Fusion(()=>({at:5,speed:20,pedal:.7,powerKW:33,gear:2}));
  const frame=encode(f.sample(10,[0,0,9.8],null,[0,0,0])!);
  const rx=new Receiver(),car={speed:0,throttle:0};
  assert.ok(rx.accept(frame,0));assert.ok(!rx.accept(frame,100));
  assert.equal(rx.read(100,car).input.throttle,.7);
  assert.equal(rx.read(800,car).input.throttle,.35);
  assert.deepEqual(rx.read(1250,car),{badge:'CAR GPS',input:car});
});

import {permitted} from '../src/link/v1/control.ts';
test('remote rev and editing stay parked, passenger permission gates simple controls',()=>{
  assert.equal(permitted({type:'rev',pedal:.5},false,true),false);
  assert.equal(permitted({type:'shift',direction:1},false,false),false);
  assert.equal(permitted({type:'shift',direction:1},false,true),true);
  assert.equal(permitted({type:'ping',token:1},false,false),true);
});
