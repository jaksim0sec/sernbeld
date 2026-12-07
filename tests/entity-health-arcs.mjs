import assert from 'node:assert/strict';
import {centeredHealthSpan} from '../src/ui/entity-health-arcs.js';
for(const [hp,max,pct,offset] of [[100,100,100,0],[65,100,65,-17.5],[40,100,40,-30],[0,100,0,-50],[120,100,100,0],[-5,100,0,-50],[15,30,50,-25]]){
 const actual=centeredHealthSpan(hp,max);
 assert.equal(actual.percent,pct);assert.ok(Math.abs(actual.offset-offset)<1e-8);
 assert.equal(-actual.offset+actual.percent/2,50);
}
assert.equal(centeredHealthSpan(1,0),null);
assert.equal(centeredHealthSpan(NaN,100),null);
console.log('PASS centered entity health arc');
