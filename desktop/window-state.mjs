// Electron window geometry is expressed in device-independent pixels (DIP).
// Keep the entire saved normal window on a currently connected work area.
const finiteInt=x=>Number.isSafeInteger(x)&&Math.abs(x)<100000;
const rect=r=>r&&['x','y','width','height'].every(k=>finiteInt(r[k]))&&r.width>0&&r.height>0;
const area=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function restoreWindow(saved,displays,primary){
  const work=rect(primary)?primary:{x:0,y:0,width:1280,height:800};
  const valid=rect(saved?.bounds)?saved.bounds:null;
  const connected=displays.filter(rect);
  const selected=valid?connected.reduce((best,r)=>area(valid,r)>area(valid,best)?r:best,work):work;
  const width=clamp(valid?.width??1400,Math.min(360,selected.width),selected.width);
  const height=clamp(valid?.height??900,Math.min(300,selected.height),selected.height);
  const visible=valid&&area(valid,selected)>0;
  const x=visible?clamp(valid.x,selected.x,selected.x+selected.width-width):selected.x+Math.round((selected.width-width)/2);
  const y=visible?clamp(valid.y,selected.y,selected.y+selected.height-height):selected.y+Math.round((selected.height-height)/2);
  return {bounds:{x,y,width,height},maximized:saved?.maximized===true};
}
