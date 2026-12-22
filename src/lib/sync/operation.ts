import {createHash} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {requireConsoleOrigin} from '@/lib/fv/workspace';
import {assertWritable} from '@/lib/readonly';
import {HttpError,handleRouteError} from '@/lib/api-response';
import {syncRevision} from '@/lib/center/skills';
import {collect,push} from './engine';

const lock=Symbol.for('aihome.skill-operation');
const shared=globalThis as unknown as Record<symbol,boolean>;
export async function operation(req:NextRequest,kind:'collect'|'push'){
  let acquired=false;
  try{
    requireConsoleOrigin(req);
    const body=await req.json().catch(()=>({}));
    const only=Array.isArray(body.only)?body.only.filter((n:unknown)=>typeof n==='string'):undefined;
    const preview=req.nextUrl.searchParams.get('dryRun')==='true';
    if(!preview)await assertWritable();
    if(shared[lock])throw new HttpError(409,'Sync busy');
    shared[lock]=true;acquired=true;
    const revision=createHash('sha256').update(JSON.stringify([kind,only??[],await syncRevision()])).digest('hex');
    if(!preview&&body.revision!==revision)throw new HttpError(409,'Preview required or skill files changed.');
    const result=await (kind==='collect'?collect:push)(only,preview);
    return NextResponse.json({...result,revision});
  }catch(e){return handleRouteError(e,'Skill sync failed',400)}
  finally {if(acquired)shared[lock]=false;}
}
