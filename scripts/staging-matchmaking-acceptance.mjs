import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {isAbsolute} from 'node:path';
import {acceptanceFailureCode,runMatchmakingAcceptance,stagingMatchmakingTransport,validAcceptanceToken} from './staging-matchmaking-acceptance-lib.mjs';

async function readPrivate(path,max){
 if(typeof path!=='string'||!isAbsolute(path))throw Error('Expected a trusted absolute path');
 // Check the opened file without waiting for a writer on a named pipe.
 const file=await open(path,constants.O_RDONLY|constants.O_NONBLOCK);
 try{
  const stat=await file.stat();
  if(!stat.isFile()||stat.size>max||(process.platform!=='win32'&&(stat.mode&0o077)))throw Error('File must be small and private');
  const buffer=Buffer.alloc(max+1);
  let count=0;
  for(;;){
   const {bytesRead}=await file.read(buffer,count,buffer.length-count,count);
   if(!bytesRead)break;
   count+=bytesRead;if(count>max)throw Error('File exceeds bound');
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,count));
 }finally{await file.close();}
}

if(process.env.GAME_STUDIO_STAGING_MATCHMAKING!=='1'||process.argv.length!==3){
 console.error('Explicit staging opt-in and an absolute private config path are required.');
 process.exitCode=2;
}else{
 try{
  const config=JSON.parse(await readPrivate(process.argv[2],8192));
  if(!config||typeof config.origin!=='string'||new URL(config.origin).origin!==process.env.GAME_STUDIO_STAGING_MATCHMAKING_ORIGIN)throw Error('Explicit staging origin confirmation required');
  if(!Array.isArray(config.tokenFiles)||config.tokenFiles.length!==3)throw Error('Three test credential files required');
  const request=stagingMatchmakingTransport(config.origin);
  const tokens=await Promise.all(config.tokenFiles.map(path=>readPrivate(path,8100).then(s=>s.trim())));
  if(!tokens.every(validAcceptanceToken))throw Error('Invalid staging tokens');
  const result=await runMatchmakingAcceptance({request,tokens,sharedCourse:config.sharedCourse,privateCourse:config.privateCourse});
  console.log(JSON.stringify({scope:'explicit-staging-matchmaking-smoke',status:'passed',...result}));
 }catch(error){
  // Do not print raw HTTP errors, credentials, course content or file paths.
  console.error(JSON.stringify({status:'failed',code:acceptanceFailureCode(error)}));
  process.exitCode=1;
 }
}
