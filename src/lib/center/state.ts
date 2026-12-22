import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { configDir } from '@/lib/sync/paths';

export function centerDb<T>(fn:(db:DatabaseSync)=>T):T {
  const dir=configDir();
  mkdirSync(dir,{recursive:true});
  const db=new DatabaseSync(path.join(dir,'personal-center.db'));
  try {
    db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)');
    return fn(db);
  } finally {db.close();}
}
export function preference<T>(name:string, fallback:T):T {
  const raw=centerDb(db=>db.prepare('SELECT value FROM preferences WHERE name=?').get(name)?.value);
  return raw?JSON.parse(String(raw)):fallback;
}
export function savePreference(name:string,value:unknown) {
  centerDb(db=>db.prepare('INSERT OR REPLACE INTO preferences(name,value) VALUES (?,?)').run(name,JSON.stringify(value)));
}
