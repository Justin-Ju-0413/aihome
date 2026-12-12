import { NextResponse } from 'next/server';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { assertWritable } from '@/lib/readonly';
import { handleRouteError,jsonError } from '@/lib/api-response';
import { loadModelCatalog } from '@/lib/center/profiles';

export async function POST(req:Request) {
  try{
    requireConsoleOrigin(req);await assertWritable();
    const {account}=await req.json();
    if(typeof account!=='string'||account==='local')return jsonError('Choose a provider account.',400);
    return NextResponse.json({models:await loadModelCatalog(account)},{headers:{'Cache-Control':'no-store'}});
  }catch(err){return handleRouteError(err,'Check the account or add models manually.',400)}
}
