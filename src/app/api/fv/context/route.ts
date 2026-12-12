import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { consolePath, getConsoleRoots, requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError, HttpError } from '@/lib/api-response';
import { excludedPath } from '@/lib/fv/project-text';
import { contextSummary, previewTargets } from '@/lib/fv/preview';
import { workspaceConfigExists } from '@/lib/workspace-config';
import { isPathWithinWorkspace } from '@/lib/path-security';

export async function GET(req:Request){
  try {
    requireConsoleOrigin(req);
    const roots=await workspaceConfigExists()?getConsoleRoots():[];
    return NextResponse.json({roots});
  } catch(err){return handleRouteError(err,'Unable to read projects');}
}
export async function POST(req:Request){
  try{
    requireConsoleOrigin(req);
    const {cwd,folder,offset,query,target}=await req.json();
    if(!await workspaceConfigExists() || typeof cwd!=='string')throw new HttpError(400,'Select a workspace.');
    const root=consolePath(cwd,{directory:true});
    if(!getConsoleRoots().includes(root))throw new HttpError(403,'Choose a configured project.');
    if(target!==undefined){
      if(typeof target!=='string'||target.length>32768)throw new HttpError(400,'Invalid selection');
      return NextResponse.json(contextSummary(root,previewTargets(root,target)));
    }
    const folderName=typeof folder==='string'&&folder?folder:'.';
    if(folderName!=='.'&&excludedPath(folderName))throw new HttpError(403,'Excluded folder');
    const dir=consolePath(folderName,{cwd:root,directory:true});
    if(!isPathWithinWorkspace(dir,[root])||path.relative(dir,path.resolve(root,folderName)))throw new HttpError(403,'Linked folder');
    const q=typeof query==='string'?query.toLowerCase():'';
    const entries=(await readdir(dir,{withFileTypes:true})).filter(e=>
      (e.isFile()||e.isDirectory())&&!excludedPath(e.name)&&e.name.toLowerCase().includes(q)
    ).sort((a,b)=>Number(b.isDirectory())-Number(a.isDirectory())||a.name.localeCompare(b.name));
    const start=Number.isSafeInteger(offset)&&offset>=0?offset:0;
    const items=entries.slice(start,start+80).map(e=>({
      name:e.name,relative:path.relative(root,path.join(dir,e.name)).split(path.sep).join('/'),directory:e.isDirectory()
    }));
    return NextResponse.json({total:entries.length,items});
  }catch(err){return handleRouteError(err,'Unable to prepare project context');}
}
