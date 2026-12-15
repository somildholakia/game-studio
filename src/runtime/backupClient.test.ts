import {expect,it,vi} from 'vitest';
import {treasureTemplate} from '../core/templates';
import {createBackupClient,type BackupRevision} from './backupClient';

it('captures the exact serialized save digest before dispatching a backup write',async()=>{
 const published:BackupRevision[]=[];
 const project=treasureTemplate();
 const fetcher:typeof fetch=async(url,init)=>{
  expect(url).toBe('/v1/projects/game/revisions');
  expect(init?.method).toBe('PUT');
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',init?.body as ArrayBuffer)),n=>n.toString(16).padStart(2,'0')).join('');
  expect(published).toEqual([{revision:3,sha}]);
  return Response.json({revision:3,sha},{status:201});
 };
 const client=createBackupClient('game','fixture-token',fetcher);
 expect(await client.save(project,2,new AbortController().signal,row=>published.push(row))).toEqual(published[0]);
});
it('does not send writes or retain expectations if the operation was canceled before dispatch',async()=>{
 const signal=new AbortController();signal.abort();
 const fetcher=vi.fn<typeof fetch>(),prepared=vi.fn();
 const client=createBackupClient('game','fixture-token',fetcher);
 await expect(client.save(treasureTemplate(),0,signal.signal,prepared)).rejects.toHaveProperty('name','AbortError');
 await expect(client.restore({revision:1,sha:'a'.repeat(64)},2,signal.signal,prepared)).rejects.toHaveProperty('name','AbortError');
 expect(fetcher).not.toHaveBeenCalled();expect(prepared).not.toHaveBeenCalled();
});
