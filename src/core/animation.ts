import type {Entity,Vec3} from './project';
export type Pose={position:Vec3;rotation:Vec3;scale:Vec3};
export type Keyframe=Pose&{time:number};
export const interpolations=['linear','smooth','step'] as const;
export type Interpolation=typeof interpolations[number];
export type Clip={loop:boolean;keys:Keyframe[];interpolation?:Interpolation;pingPong?:boolean};
const vec=(v:unknown):v is Vec3=>Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=100000);
export function readClip(raw:unknown):Clip{
 const c=raw as Clip;if(!c||typeof c.loop!=='boolean'||!Array.isArray(c.keys)||!c.keys.length||c.keys.length>128)throw Error('Invalid animation clip');
 if(c.interpolation!==undefined&&!interpolations.includes(c.interpolation))throw Error('Invalid animation interpolation');
 if(c.pingPong!==undefined&&typeof c.pingPong!=='boolean')throw Error('Invalid animation ping-pong setting');
 let last=-1;const keys=c.keys.map(k=>{if(!k||!Number.isFinite(k.time)||k.time<0||k.time>60||k.time<=last||!vec(k.position)||!vec(k.rotation)||!vec(k.scale))throw Error('Invalid animation keyframe');last=k.time;return {time:k.time,position:k.position,rotation:k.rotation,scale:k.scale};});
 if(keys[0].time!==0)throw Error('Animation must start at zero');
 return {loop:c.loop,keys,...(c.interpolation!==undefined?{interpolation:c.interpolation}:{}),...(c.pingPong!==undefined?{pingPong:c.pingPong}:{})};
}
export function capture(e:Entity,time:number):Clip{
 const old=e.animation??{loop:true,keys:[]};
 const key={time,position:[...e.position] as Vec3,rotation:[...e.rotation] as Vec3,scale:[...e.scale] as Vec3};
 return readClip({...old,keys:[...old.keys.filter(k=>k.time!==time),key].sort((a,b)=>a.time-b.time)});
}
export function retimeKeyframe(clip:Clip,from:number,to:number):Clip{
 if(from===0)throw Error('The starting keyframe stays at 0 seconds.');
 const original=clip.keys.find(key=>key.time===from);
 if(!original)throw Error('Select an existing keyframe.');
 if(!Number.isFinite(to)||to<=0||to>60)throw Error('Choose a new time above 0 and up to 60 seconds.');
 if(from===to)return clip;
 if(clip.keys.some(key=>key.time===to))throw Error('A keyframe already exists at that time.');
 return readClip({...clip,keys:clip.keys.map(key=>key===original?{...key,time:to}:key).sort((a,b)=>a.time-b.time)});
}
export function copyKeyframe(clip:Clip,from:number,to:number):Clip{
 const original=clip.keys.find(key=>key.time===from);
 if(!original)throw Error('Select an existing keyframe.');
 if(!Number.isFinite(to)||to<=0||to>60)throw Error('Choose a new time above 0 and up to 60 seconds.');
 if(clip.keys.some(key=>key.time===to))throw Error('A keyframe already exists at that time.');
 if(clip.keys.length>=128)throw Error('This clip already has 128 keyframes.');
 const key:Keyframe={time:to,position:[...original.position],rotation:[...original.rotation],scale:[...original.scale]};
 return readClip({...clip,keys:[...clip.keys,key].sort((a,b)=>a.time-b.time)});
}
export function scaleClipDuration(clip:Clip,duration:number):Clip{
 const previous=clip.keys.at(-1)?.time??0;
 if(previous<=0)throw Error('Add another keyframe before scaling the clip.');
 if(!Number.isFinite(duration)||duration<=0||duration>60)throw Error('Choose a duration above 0 and up to 60 seconds.');
 if(duration===previous)return clip;
 let last=-1;
 const keys=clip.keys.map((key,index)=>{
  const time=index===clip.keys.length-1?duration:key.time/previous*duration;
  if(time<=last)throw Error('The new duration is too short to keep distinct keyframe times.');
  last=time;return {...key,time};
 });
 return readClip({...clip,keys});
}
/** Mirror authored key times without changing interpolation or loop configuration. */
export function reverseClip(clip:Clip):Clip{
 const duration=clip.keys.at(-1)?.time??0;
 if(duration<=0)throw Error('Add another keyframe before reversing the clip.');
 let last=-1;
 const keys=[...clip.keys].reverse().map(key=>{
  const time=duration-key.time;
  if(time<=last)throw Error('These keyframes are too close to reverse without losing a pose.');
  last=time;
  return {...key,time};
 });
 return readClip({...clip,keys});
}
/** Reflect positions around frame zero; time, rotation and scale are untouched. */
export function mirrorTranslationPath(clip:Clip,axis:0|1|2):Clip{
 const origin=clip.keys[0].position[axis];
 return readClip({...clip,keys:clip.keys.map(key=>{
  const position=[...key.position] as Vec3;
  position[axis]=origin-(position[axis]-origin);
  return {...key,position};
 })});
}
/** Rebase the source's translation offsets onto a new object without copying its pose. */
export function copyTranslationPath(source:Clip,target:Pose):Clip{
 const clip=readClip(source);
 const origin=clip.keys[0].position;
 if(!clip.keys.some(key=>key.position.some((coordinate,axis)=>coordinate!==origin[axis])))throw Error('The source has no movement to copy.');
 return readClip({...clip,keys:clip.keys.map(key=>({
  time:key.time,
  position:[target.position[0]+(key.position[0]-origin[0]),target.position[1]+(key.position[1]-origin[1]),target.position[2]+(key.position[2]-origin[2])],
  rotation:[...target.rotation],scale:[...target.scale],
 }))});
}
export function canAnimateTransform(entity:Pick<Entity,'kind'|'role'>):boolean{
 return entity.kind!=='ground'&&entity.kind!=='terrain'&&(!entity.role||entity.role==='decoration');
}
export function sample(clip:Clip,time:number):Pose{
 const keys=clip.keys;const duration=keys[keys.length-1].time;
 const safeTime=Number.isFinite(time)?time:0;
 const period=clip.pingPong?duration*2:duration;
 const phase=period>0&&clip.loop?((safeTime%period)+period)%period:Math.max(0,Math.min(duration,safeTime));
 const t=clip.loop&&clip.pingPong&&phase>duration?period-phase:phase;
 if(t<=keys[0].time)return keys[0];
 let i=1;while(i<keys.length&&keys[i].time<t)i++;if(i===keys.length)return keys[keys.length-1];
 const a=keys[i-1],b=keys[i];
 if(t===b.time)return b;
 const raw=(t-a.time)/(b.time-a.time);
 const f=clip.interpolation==='step'?0:clip.interpolation==='smooth'?raw*raw*(3-2*raw):raw;
 const lerp=(a:Vec3,b:Vec3):Vec3=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];
 return {position:lerp(a.position,b.position),rotation:lerp(a.rotation,b.rotation),scale:lerp(a.scale,b.scale)};
}
