import {NextRequest, NextResponse} from 'next/server';
import { applyProfile,editProfile,modelState,previewProfile,restoreProfile,saveProfile } from '@/lib/center/profiles';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { assertWritable } from '@/lib/readonly';
import { handleRouteError,jsonError } from '@/lib/api-response';

export function GET(req:Request){
  try { requireConsoleOrigin(req);return NextResponse.json(modelState(),{headers:{'Cache-Control':'no-store'}}); }
  catch(e){return handleRouteError(e,'Cannot read model settings');}
}
export async function POST(req:NextRequest){
  try{
    requireConsoleOrigin(req);
    const body=await req.json();
    if(body.action==='preview')return NextResponse.json(previewProfile(body));
    await assertWritable();
    switch(body.action){
      case 'save': return NextResponse.json(saveProfile(body));
      case 'apply': return NextResponse.json(applyProfile(body,body.revision));
      case 'restore': restoreProfile(body.id);break;
      case 'remove': case 'star': editProfile(body.id,body.action);break;
      default: return jsonError('Unsupported action',400);
    }
    return NextResponse.json({ok:true});
  }catch(e){return handleRouteError(e,'Cannot update model settings');}
}
