import { NextResponse } from 'next/server';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { inventory } from '@/lib/center/skills';
import {handleRouteError} from '@/lib/api-response';
export async function GET(req: Request) {
  try{requireConsoleOrigin(req);return NextResponse.json(await inventory())}
  catch(e){return handleRouteError(e,'Cannot read skills')}
}
