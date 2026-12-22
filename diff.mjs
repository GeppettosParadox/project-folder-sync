import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const MAX_TEXT_BYTES=128*1024;
export const MAX_LINES=1200;

export async function readReviewedText(file,expected){
 const before=await fs.lstat(file);
 if(!before.isFile()||before.isSymbolicLink())throw Error('Compared path is not a regular file.');
 if(before.size>MAX_TEXT_BYTES)return {supported:false,reason:'File exceeds the 128 KiB text comparison limit.'};
 const handle=await fs.open(file,'r');
 let data;
 try{
   const buffer=Buffer.alloc(MAX_TEXT_BYTES+1);let offset=0;
   for(;;){
     const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);
     if(!bytesRead)break;
     offset+=bytesRead;if(offset>=buffer.length)return {supported:false,reason:'File exceeds the 128 KiB text comparison limit.'};
   }
   data=buffer.subarray(0,offset);
 }finally{await handle.close();}
 const after=await fs.lstat(file);
 const hash=createHash('sha256').update(data).digest('hex');
 if(!after.isFile()||after.isSymbolicLink()||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||hash!==expected)throw Error('File changed since preview. Run a new preview before comparing.');
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);}
 catch{return {supported:false,reason:'File is not valid UTF-8 text.'};}
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))return {supported:false,reason:'Binary or control-character file; comparison is unavailable.'};
 return {supported:true,text};
}
function split(text){
 if(!text)return [];
 const tokens=text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g)||[];
 return tokens.map((token,i)=>{
   const ending=token.endsWith('\r\n')?'CRLF':token.endsWith('\n')?'LF':token.endsWith('\r')?'CR':'none';
   const content=ending==='none'?token:token.slice(0,ending==='CRLF'?-2:-1);
   return {num:i+1,text:content,eol:ending,token};
 });
}
function publicLine(line){return line?{num:line.num,text:line.text,eol:line.eol}:null;}
// Deterministic bounded line LCS. Pair unmatched runs as replacements in the
// UI, without claiming a semantic or three-way merge.
export function compareText(local,cloud){
 const a=split(local),b=split(cloud);
 if(a.length>MAX_LINES||b.length>MAX_LINES)return {supported:false,reason:'File exceeds the 1,200-line comparison limit.'};
 const width=b.length+1,table=new Uint16Array((a.length+1)*width);
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
   table[i*width+j]=a[i].token===b[j].token?1+table[(i+1)*width+j+1]:Math.max(table[(i+1)*width+j],table[i*width+j+1]);
 const rows=[],counts={equal:0,changed:0,localOnly:0,cloudOnly:0};
 let i=0,j=0,left=[],right=[];
 function flush(){
   for(let k=0;k<Math.max(left.length,right.length);k++){
     const l=left[k],r=right[k],kind=l&&r?'changed':l?'localOnly':'cloudOnly';
     counts[kind]++;rows.push({kind,local:publicLine(l),cloud:publicLine(r)});
   }
   left=[];right=[];
 }
 while(i<a.length||j<b.length){
   if(i<a.length&&j<b.length&&a[i].token===b[j].token){flush();counts.equal++;rows.push({kind:'equal',local:publicLine(a[i++]),cloud:publicLine(b[j++])});}
   else if(i<a.length&&(j===b.length||table[(i+1)*width+j]>=table[i*width+j+1]))left.push(a[i++]);
   else right.push(b[j++]);
 }
 flush();
 return {supported:true,rows,counts,localLines:a.length,cloudLines:b.length};
}
