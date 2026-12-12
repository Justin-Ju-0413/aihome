import { NextResponse } from 'next/server';
import { assertWritable } from '@/lib/readonly';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError,jsonError } from '@/lib/api-response';
import { savePreference } from '@/lib/center/state';

export async function PUT(req:Request) {
  try{
    requireConsoleOrigin(req);await assertWritable();
    const {limit}=await req.json();
    if(!Number.isFinite(limit)||limit<0||limit>1e8)return jsonError('Invalid budget',400);
    savePreference('budget',Math.round(limit*100)/100);
    return NextResponse.json({ok:true});
  }catch(e){return handleRouteError(e,'Cannot update budget');}
}
