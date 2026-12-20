import {test} from 'node:test';
import assert from 'node:assert/strict';
import {leadMs,projectedSpeed} from '../src/link/v1/latency.ts';
test('output estimate follows route and manual override is absolute',()=>{
  assert.equal(leadMs(.18,null),180);
  assert.equal(leadMs(.18,120),120);
  assert.equal(leadMs(.18,0),0);
  assert.equal(leadMs(undefined,null),0);
  assert.equal(leadMs(2,null),350);
});
test('advance only steady changes, cap prediction, never launch from rest',()=>{
  assert.equal(projectedSpeed(10,2,0,200),10.4);
  assert.equal(projectedSpeed(10,-2,0,200),9.6);
  assert.equal(projectedSpeed(10,5,22,200),10);
  assert.equal(projectedSpeed(0,5,0,300),0);
  assert.equal(projectedSpeed(10,20,0,350),11.5);
});
