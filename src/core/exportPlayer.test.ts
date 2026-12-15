import {describe,expect,it,vi} from 'vitest';
import {createExportPlayerLoader} from './exportPlayer';

describe('on-demand export player',()=>{
 it('makes no request until export, shares work, and preserves the exact bytes for later exports',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(Uint8Array.of(41,5,255,67)));
  const load=createExportPlayerLoader('/player-release.js',fetcher);
  expect(fetcher).not.toHaveBeenCalled();
  const first=load();
  expect(load()).toBe(first);
  expect(await first).toEqual(Uint8Array.of(41,5,255,67));
  expect(load()).toBe(first);
  expect(fetcher).toHaveBeenCalledOnce();
 });
 it('does not cache a missing asset or an HTML app-shell fallback',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:503})).mockResolvedValueOnce(new Response('  <!doctype html><html></html>',{headers:{'content-type':'application/octet-stream'}})).mockResolvedValueOnce(new Response('(()=>{})();'));
  const load=createExportPlayerLoader('/player-release.js',fetcher);
  await expect(load()).rejects.toThrow('try exporting again');
  await expect(load()).rejects.toThrow('try exporting again');
  expect(new TextDecoder().decode(await load())).toBe('(()=>{})();');
  expect(fetcher.mock.calls.map(call=>call[1]?.cache)).toEqual(['default','reload','reload']);
 });
 it('aborts a stalled request and lets the next export try again',async()=>{
  const fetcher=vi.fn<typeof fetch>()
   .mockImplementationOnce(async(_url,options)=>new Promise<Response>((_resolve,reject)=>options?.signal?.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})))
   .mockResolvedValueOnce(new Response('player'));
  const load=createExportPlayerLoader('/player-release.js',fetcher,15);
  await expect(load()).rejects.toThrow('try exporting again');
  expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(new TextDecoder().decode(await load())).toBe('player');
 });
});
