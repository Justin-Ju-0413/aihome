import {NextResponse} from 'next/server';
import {Registry} from '@/lib/registry/registry';
import {BUILTIN_ADAPTERS} from '@/lib/registry/adapters';
import {assertWritable} from '@/lib/readonly';
import {requireConsoleOrigin} from '@/lib/fv/workspace';
import {handleRouteError,jsonError} from '@/lib/api-response';

export async function PUT(req:Request){
 const reg=new Registry();
 try{
   requireConsoleOrigin(req);await assertWritable();
   const {name,enabled}=await req.json();
   const adapter=BUILTIN_ADAPTERS.find(a=>a.name===name);
   if(!adapter||typeof enabled!=='boolean')return jsonError('Unknown platform',400);
   reg.open();reg.registerPlatform(name,adapter.skillDir);
   if(reg.listPlatforms().find(p=>p.name===name)?.install_dir!==adapter.skillDir)return jsonError('Installation path changed',409);
   reg.setPlatformEnabled(name,enabled);
   return NextResponse.json({ok:true});
 }catch(e){return handleRouteError(e,'Platform update failed')}
 finally{reg.close()}
}
