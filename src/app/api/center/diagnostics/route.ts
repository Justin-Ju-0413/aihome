import {NextResponse} from 'next/server';
import {diagnostics,snapshot} from '@/lib/center/diagnostics';
import {requireConsoleOrigin} from '@/lib/fv/workspace';
import {assertWritable} from '@/lib/readonly';
import {handleRouteError,jsonError} from '@/lib/api-response';

export function GET(req:Request){
 try{requireConsoleOrigin(req);return NextResponse.json(diagnostics(),{headers:{'Cache-Control':'no-store'}})}
 catch(e){return handleRouteError(e,'Diagnostic unavailable')}
}
export async function POST(req:Request){
 try{
   requireConsoleOrigin(req);await assertWritable();
   const {revision,id,action}=await req.json();
   if(action!=='backup' && !(action==='restore'&&typeof id==='string'&&id))return jsonError('Choose a snapshot',400);
   return NextResponse.json(snapshot(revision,action==='restore'?id:undefined));
 }catch(e){return handleRouteError(e,'Cannot update workspace backup')}
}
