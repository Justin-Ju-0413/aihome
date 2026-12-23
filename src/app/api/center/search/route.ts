import { NextResponse } from 'next/server';
import { requireConsoleOrigin } from '@/lib/fv/workspace';
import { handleRouteError } from '@/lib/api-response';
import { getWorkspaceConfig,workspaceConfigExists } from '@/lib/workspace-config';
import { scanDirectories } from '@/lib/scanner';
import { withLocalDb } from '@/lib/center/tools';
import { workbenchDbPath } from '@/lib/workbench/db';

export async function GET(request:Request) {
  try {
    requireConsoleOrigin(request);
    const items:{label:string;url:string}[]=[];
    if(await workspaceConfigExists()) {
      const result=await scanDirectories((await getWorkspaceConfig()).paths);
      for(const a of result.agents) items.push({label:a.name,url:'/agents/'+encodeURIComponent(a.id)});
    }
    try {
      const sites=withLocalDb(workbenchDbPath(),db=>db.prepare('SELECT name FROM sites ORDER BY name').all(),[]);
      for(const site of sites)items.push({label:String(site.name),url:'/models?tab=workbench&q='+encodeURIComponent(String(site.name))});
    } catch { /* Other search results remain available. */ }
    return NextResponse.json({items});
  } catch(err) { return handleRouteError(err,'Search unavailable'); }
}
