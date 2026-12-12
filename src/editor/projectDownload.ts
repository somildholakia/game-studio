import type {Project} from '../core/project';

export function downloadProjectJson(project:Project,filename='world.game-studio.json'){
 downloadJson(project,filename);
}

export function downloadJson(data:unknown,filename:string){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download=filename;
 anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
