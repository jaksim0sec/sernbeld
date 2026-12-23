// The follow camera may be shifted a little, never out of the host's range.
import assert from 'node:assert/strict';
import {CAMERA_TASTE,cleanTaste,openCameraTaste} from '../platform/web/camera-taste.mjs';
const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},authored={boom:3.1,pivot:1.43,fov:52};
assert.deepEqual(openCameraTaste(storage,'c').frame(authored),authored,'untouched camera is the authored one');
store.set('c',JSON.stringify({boom:.5,fov:-10,pitch:-8,pivot:99,other:1}));
const t=openCameraTaste(storage,'c');assert.deepEqual(t.value,{pitch:-8,fov:-10,boom:.5,pivot:.15});
assert.deepEqual(t.frame(authored),{boom:3.6,pivot:1.58,fov:42});
for(const v of [authored,{boom:7.5,pivot:2.9,fov:34},{boom:1,pivot:.5,fov:90}])for(const side of ['min','max']){store.set('c',JSON.stringify(Object.fromEntries(CAMERA_TASTE.map(k=>[k.key,k[side]]))));const f=openCameraTaste(storage,'c').frame(v);assert(f.boom>=1&&f.boom<=8&&f.pivot>=.5&&f.pivot<=3&&f.fov>=30&&f.fov<=90);}
store.set('c','broken');assert.deepEqual(openCameraTaste(storage,'c').value,cleanTaste());
console.log('PASS camera taste');
