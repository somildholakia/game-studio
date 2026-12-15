import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {restore,persist,createWorkspaceSession,WorkspaceConflictError,listProjects,openProjectCopy,saveProjectCopy,archiveProjectCopy,renameProjectCopy,deleteProjectCopy} from './persistence';
import {initialProject,parseProject} from './project';
beforeEach(()=>{vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);vi.stubGlobal('localStorage',{getItem:vi.fn(()=>null)});});
afterEach(()=>vi.unstubAllGlobals());
describe('local project database',()=>{
 it('returns null for an empty database and restores committed data',async()=>{expect(await restore()).toBeNull();const p=initialProject();await persist(p);expect((await restore())?.entities).toEqual(p.entities);});
 it('orders overlapping saves',async()=>{const p=initialProject();await Promise.all([persist({...p,name:'First'}),persist({...p,name:'Last'})]);expect((await restore())?.name).toBe('Last');});
 it('migrates legacy data without deleting the backup',async()=>{const p={...initialProject(),name:'Legacy'};vi.stubGlobal('localStorage',{getItem:vi.fn(()=>JSON.stringify(p))});expect((await restore())?.name).toBe('Legacy');vi.stubGlobal('localStorage',{getItem:vi.fn(()=>null)});expect((await restore())?.name).toBe('Legacy');});
 it('keeps IndexedDB autosave usable when policy denies only the old store',async()=>{
  const read=vi.fn(()=>{throw new DOMException('Legacy storage denied','SecurityError');});
  vi.stubGlobal('localStorage',{getItem:read});
  const session=createWorkspaceSession();expect(await session.restore()).toBeNull();
  const project={...initialProject(),name:'New IndexedDB workspace'};
  await session.persist(project);
  expect((await createWorkspaceSession().restore())?.name).toBe(project.name);
  expect(read).toHaveBeenCalledTimes(1);
 });
 it('does not hide unexpected legacy storage failures',async()=>{
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error('Unexpected storage failure');}});
  await expect(restore()).rejects.toThrow('Unexpected storage failure');
 });
 it('does not silently accept malformed legacy data',async()=>{vi.stubGlobal('localStorage',{getItem:vi.fn(()=>'{bad json')});await expect(restore()).rejects.toThrow();});
});

describe('atomic workspace sessions',()=>{
 it('rejects stale tab writes and preserves the winning version',async()=>{
  const first=createWorkspaceSession(),second=createWorkspaceSession();
  expect(await first.restore()).toBeNull();const p=initialProject();await first.persist(p);
  const restored=(await second.restore())!;await second.persist(restored);
  await first.persist({...p,name:'First tab edit'});
  await expect(second.persist({...restored,name:'Stale edit'})).rejects.toBeInstanceOf(WorkspaceConflictError);
  expect((await restore())?.name).toBe('First tab edit');
  await expect(second.persist({...restored,name:'Still stale'})).rejects.toBeInstanceOf(WorkspaceConflictError);
  await second.persist({...restored,name:'Explicit replacement'},true);
  expect((await restore())?.name).toBe('Explicit replacement');
  await expect(first.persist({...p,name:'Outdated again'})).rejects.toBeInstanceOf(WorkspaceConflictError);
 });
 it('serializes changes in one session and lets exactly one new workspace win',async()=>{
  const a=createWorkspaceSession(),b=createWorkspaceSession();await Promise.all([a.restore(),b.restore()]);
  const p=initialProject();
  const results=await Promise.allSettled([a.persist({...p,name:'A'}),b.persist({...p,name:'B'})]);
  expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1);
  const winner=results[0].status==='fulfilled'?a:b;
  await Promise.all([winner.persist({...p,name:'Next'}),winner.persist({...p,name:'Last'})]);
  expect((await restore())?.name).toBe('Last');
 });
});

describe('local workspace conflict recovery',()=>{
 it('preserves the exact losing project separately and reopens the current revision without writing it',async()=>{
  const first=createWorkspaceSession(),stale=createWorkspaceSession();
  await first.restore();
  const original=initialProject();await first.persist(original);
  const open=(await stale.restore())!;
  const latest={...original,name:'Saved in first tab'};await first.persist(latest);
  const local={...open,name:'Edits in the losing tab',entities:open.entities.map(e=>({...e,color:'#991133'}))};
  await expect(stale.persist(local)).rejects.toBeInstanceOf(WorkspaceConflictError);

  const {project,copy}=await stale.recover(local);
  expect(project.name).toBe(latest.name);
  expect(copy.name).toMatch(/^Edits in the losing tab \(recovery .*Z\)$/);
  expect(await listProjects()).toEqual([copy]);
  expect(await openProjectCopy(copy.id)).toEqual(parseProject(JSON.stringify(local)));
  expect((await restore())?.name).toBe(latest.name);
  await stale.persist(project);
  await first.persist({...latest,name:'First tab can still write'});
  await expect(stale.persist({...project,name:'Now stale again'})).rejects.toBeInstanceOf(WorkspaceConflictError);
 });
 it('does not change the active version or overwrite a copy if the library insert fails',async()=>{
  const first=createWorkspaceSession(),stale=createWorkspaceSession();
  await first.restore();const original=initialProject();await first.persist(original);
  const existing=await saveProjectCopy(original,'Existing copy');
  await stale.restore();await first.persist({...original,name:'Already saved'});
  const random=vi.spyOn(crypto,'randomUUID').mockReturnValue(existing.id as ReturnType<typeof crypto.randomUUID>);
  try{await expect(stale.recover({...original,name:'Unsaved changes'})).rejects.toThrow();}
  finally{random.mockRestore();}
  expect(await listProjects()).toEqual([existing]);
  expect((await openProjectCopy(existing.id)).name).toBe('Existing copy');
  expect((await restore())?.name).toBe('Already saved');
  await expect(stale.persist({...original,name:'Still stale'})).rejects.toBeInstanceOf(WorkspaceConflictError);
 });
 it('does not create a recovery copy if there is no saved workspace to reopen',async()=>{
  const tab=createWorkspaceSession();await tab.restore();
  await expect(tab.recover(initialProject())).rejects.toThrow('No saved workspace');
  expect(await listProjects()).toEqual([]);
 });
});


describe('verified local library archives',()=>{
 it('keeps the label separate from the full authored snapshot and never changes the active revision',async()=>{
  const current=createWorkspaceSession(),other=createWorkspaceSession(),base=initialProject();
  await current.restore();await current.persist({...base,name:'Workspace in progress'});
  const authored={...base,name:'Archived original',entities:base.entities.map(e=>({...e,color:'#116644'}))};
  const originalActive=(await other.restore())!;
  const first=await archiveProjectCopy(authored,'Historical label'),second=await archiveProjectCopy(authored,'Historical label');
  expect(first.id).not.toBe(second.id);
  expect((await listProjects()).map(r=>r.name)).toEqual(['Historical label','Historical label']);
  expect(await openProjectCopy(first.id)).toEqual(parseProject(JSON.stringify(authored)));
  expect(await restore()).toEqual(originalActive);
  // The tab checked out before the archive can still save with its original revision.
  await other.persist({...originalActive,name:'Workspace continues independently'});
  expect((await restore())?.name).toBe('Workspace continues independently');
 });
 it('does not overwrite an existing library record on an ID collision',async()=>{
  const original=initialProject();const existing=await saveProjectCopy(original,'Existing library entry');
  const uuid=vi.spyOn(crypto,'randomUUID').mockReturnValue(existing.id as ReturnType<typeof crypto.randomUUID>);
  try{await expect(archiveProjectCopy({...original,name:'Cloud project'},'Backup copy')).rejects.toThrow();}
  finally{uuid.mockRestore();}
  expect(await listProjects()).toEqual([existing]);
  expect((await openProjectCopy(existing.id)).name).toBe('Existing library entry');
 });
});

it('renames only snapshot metadata, preserves the active workspace, and does not recreate missing copies',async()=>{
 const active={...initialProject(),name:'Live'},original={...initialProject(),name:'Original saved title'};
 await persist(active);
 const copy=await archiveProjectCopy(original,'Old label');
 const project=await openProjectCopy(copy.id);
 await expect(renameProjectCopy(copy.id,'   ')).rejects.toThrow('library label');
 await renameProjectCopy(copy.id,'  New label  ');
 expect(await listProjects()).toEqual([{...copy,name:'New label'}]);
 expect(await openProjectCopy(copy.id)).toEqual(project);
 expect((await restore())?.name).toBe(active.name);
 await deleteProjectCopy(copy.id);
 await expect(renameProjectCopy(copy.id,'Cannot resurrect')).rejects.toThrow('Saved project not found');
 expect(await listProjects()).toEqual([]);
});
