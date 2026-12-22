import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreWindow} from './window-state.mjs';
const primary={x:0,y:0,width:1920,height:1040};
const left={x:-1280,y:0,width:1280,height:800};
test('normal desktop window restores on the original connected monitor',()=>{
 const saved={bounds:{x:-1000,y:80,width:900,height:600},maximized:true};
 assert.deepEqual(restoreWindow(saved,[primary,left],primary),saved);
});
test('removed monitor, bad preferences and smaller work areas recover within screen',()=>{
 const removed=restoreWindow({bounds:{x:4000,y:200,width:2000,height:1100}},[primary],primary);
 assert.deepEqual(removed.bounds,{x:0,y:0,width:1920,height:1040});
 const tiny={x:0,y:0,width:320,height:250};assert.deepEqual(restoreWindow(null,[tiny],tiny).bounds,tiny);
 const bad=restoreWindow({bounds:{x:NaN,y:0,width:-1,height:0}},[primary],primary);
 assert.deepEqual(bad.bounds,{x:260,y:70,width:1400,height:900});
});
