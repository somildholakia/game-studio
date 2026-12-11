import {useEffect,useRef,useState} from 'react';
import {validateTextureImage} from '../core/assets';
import {encodeEmbeddedTexturePng} from '../core/imageTexturePng';
import {encodeImageTexture,IMAGE_TEXTURE_SIZE,type ImageTexture,type TextureStyle} from '../core/textures';
export function ImageTexturePanel({value,pattern,onChange,onError}:{value?:ImageTexture;pattern?:TextureStyle;onChange:(v:ImageTexture|undefined)=>void;onError:(message:string)=>void}){
 const [busy,setBusy]=useState(false),alive=useRef(true),latest=useRef({value,pattern,onChange,onError}),imageInput=useRef<HTMLInputElement>(null),importing=useRef(false);latest.current={value,pattern,onChange,onError};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const exporting=useRef(false),[exportBusy,setExportBusy]=useState(false);
 async function downloadTexture(){
  if(!value||exporting.current)return;
  exporting.current=true;setExportBusy(true);
  try{
   const png=await encodeEmbeddedTexturePng(value);
   if(!alive.current||latest.current.value!==value)return;
   const url=URL.createObjectURL(png);
   try{const link=document.createElement('a');link.href=url;link.download='embedded-texture.png';link.click();}
   finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch(err){if(alive.current&&latest.current.value===value)onError(String(err));}
  finally{exporting.current=false;if(alive.current)setExportBusy(false);}
 }
 async function importTexture(input:HTMLInputElement){
 const file=input.files?.[0];input.value='';if(!file||importing.current)return;importing.current=true;setBusy(true);
 try{
 if(file.size>2*1024*1024)throw Error('Image exceeds 2 MiB');
 const mime=/\.png$/i.test(file.name)?'image/png':/\.jpe?g$/i.test(file.name)?'image/jpeg':'';
 const bytes=new Uint8Array(await file.arrayBuffer());validateTextureImage(bytes,mime);
 const bitmap=await createImageBitmap(new Blob([bytes],{type:mime}));try{
 if(!bitmap.width||!bitmap.height||bitmap.width>4096||bitmap.height>4096)throw Error('Invalid decoded dimensions');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=IMAGE_TEXTURE_SIZE;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image conversion unavailable');
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 const next=encodeImageTexture(file.name,ctx.getImageData(0,0,canvas.width,canvas.height).data);
 if(alive.current){if(latest.current.value!==value||latest.current.pattern!==pattern)throw Error('Texture changed during import. Try again.');latest.current.onChange(next);}
 }finally{bitmap.close();}
 }catch(err){if(alive.current)latest.current.onError(String(err));}finally{importing.current=false;if(alive.current)setBusy(false);}
 }
 return <fieldset><legend>Image texture</legend><p className="hint">Import a static PNG or JPEG up to 2 MiB. The image is resampled to 128 × 128 pixels and embedded in the project.</p>
 <button type="button" aria-label="Import image texture" aria-busy={busy} aria-disabled={busy} onClick={()=>{if(!importing.current)imageInput.current?.click();}}>{busy?'Importing…':'Import image texture'}</button>
 <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg" disabled={busy} onChange={e=>void importTexture(e.currentTarget)}/>{value&&<><p>{value.name}</p><button type="button" aria-disabled={exportBusy} onClick={()=>void downloadTexture()}>Download embedded PNG</button><p className="hint">Downloads the original embedded pixels at 128 × 128, without object placement or repeat settings.</p>{(['repeatU','repeatV'] as const).map(key=><label key={key}>{key==='repeatU'?'Image horizontal repeat':'Image vertical repeat'}<input type="number" min=".25" max="32" step=".25" value={value[key]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=.25&&n<=32)onChange({...value,[key]:n});}}/></label>)}<button onClick={()=>onChange(undefined)}>Remove image texture</button></>}</fieldset>;
}
