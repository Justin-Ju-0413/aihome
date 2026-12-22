import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { parse as toml } from 'smol-toml';
import { parse, type ParseError } from 'jsonc-parser';
import { fvDbPath } from '@/lib/fv/paths';
import { catalog, runnerName, type Tool, type ToolId } from './catalog';

const run = promisify(execFile);
export function withLocalDb<T>(file: string, query: (db: DatabaseSync) => T, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  const db = new DatabaseSync(file, { readOnly: true });
  try { return query(db); } finally { db.close(); }
}
export function nativeConfig(id: ToolId, home = process.env.AIHOME_CENTER_HOME || os.homedir()) {
  const candidates: Partial<Record<ToolId, string[]>> = {
    'codex': [process.env.AIHOME_VAULT_CODEX_CONFIG || path.join(process.env.CODEX_HOME || path.join(home, '.codex'), 'config.toml')],
    'opencode': [process.env.AIHOME_VAULT_OPENCODE_CONFIG || path.join(home, '.config/opencode/opencode.json'),
      path.join(home, '.config/opencode/opencode.jsonc'), path.join(home,'.opencode/opencode.json')],
    'claude-code': [process.env.AIHOME_VAULT_CLAUDE_CODE_CONFIG || path.join(home,'.claude/settings.json')],
    dsh: [path.join(home,'.dsh/settings.yaml')],
    zcode: [path.join(home,'.zcode/settings.json'), path.join(home,'.zcode/cli/settings.json')],
    openclaw: [path.join(home,'.openclaw/openclaw.json')],
  };
  const files = candidates[id] ?? [];
  return files.find(f => fs.existsSync(f)) ?? files[0];
}

const name = (v: unknown) => typeof v === 'string' && !/^(sk-|bearer|eyJ)/i.test(v) && /^[\p{L}\d_.:/ -]{1,100}$/u.test(v) ? v : null;
export function inspectConfig(id: ToolId, file?: string) {
  const empty = { model: null, provider: null, invalid: false };
  if (!file || !fs.existsSync(file)) return empty;
  try {
    const info = fs.lstatSync(file);
    if (!info.isFile() || info.size > 1024 * 1024) throw Error();
    const raw = fs.readFileSync(file, 'utf8');
    if (id === 'dsh') return { ...empty, model: name(raw.match(/^\s*model:\s*['"]?([\w./:-]+)/m)?.[1]), provider: name(raw.match(/^\s*provider:\s*['"]?([\w./:-]+)/m)?.[1]) };
    const errors: ParseError[] = [];
    const data = id === 'codex' ? toml(raw) : parse(raw, errors, { allowTrailingComma: true });
    if (errors.length || !data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    const model = name(data.env?.ANTHROPIC_MODEL ?? data.model ?? data.agents?.defaults?.model?.primary);
    const provider = name(data.model_provider ?? (model?.includes('/') ? model.split('/')[0] : undefined));
    return { ...empty, model, provider };
  } catch { return { ...empty, invalid: true }; }
}

export function executableFor(binary: string, custom?: string, search = process.env.PATH || '') {
  const dirs = search.split(path.delimiter).map(d => d.replace(/^"|"$/g,'')).filter(d => path.isAbsolute(d));
  const extensions = process.platform === 'win32' ? ['.exe','.cmd','.bat'] : [''];
  const paths = custom && custom !== binary ? [custom] : dirs.flatMap(dir => extensions.map(ext => path.join(dir, binary + ext)));
  for (const file of paths) {
    if (!path.isAbsolute(file)) continue;
    try {
      fs.accessSync(file, fs.constants.X_OK);
      if (fs.statSync(file).isFile()) return file;
    } catch { /* missing */ }
  }
  return null;
}

async function localVersion(exe: string | null, binary: string) {
  if (!exe || ![binary,binary + '.exe'].includes(path.basename(exe).toLowerCase())) return null;
  try {
    const { stdout } = await run(exe, ['--version'], { timeout: 1600, windowsHide: true, maxBuffer: 4096 });
    return stdout.match(/\b\d+\.\d+(?:\.\d+){0,2}\b/)?.[0] ?? null;
  } catch { return null; }
}

export async function discover(probe = false): Promise<Tool[]> {
  const home = process.env.AIHOME_CENTER_HOME || os.homedir();
  let paths: Record<string,string> = {};
  let linked = false;
  try {
    withLocalDb(fvDbPath(), db => {
      paths = Object.fromEntries(db.prepare("SELECT key, value FROM settings WHERE key LIKE 'connection.%path'").all().map(row => [String(row.key),String(row.value)]));
      linked = !!db.prepare('SELECT 1 FROM workbuddy_auth WHERE client_id=?').get(process.env.AIHOME_WORKBUDDY_CLIENT_ID ?? '');
    }, undefined);
  } catch { /* A previous schema may not contain Console settings. */ }
  return Promise.all(catalog.map(async ([id,label,command,folder]): Promise<Tool> => {
    const custom = paths['connection.' + (id === 'hermes' ? 'hermes_cli' : runnerName(id)) + '_path'];
    const exe = executableFor(command, custom, process.env.AIHOME_CENTER_PATH ?? process.env.PATH);
    const file = nativeConfig(id,home);
    const configured = !!file && fs.existsSync(file);
    const data = inspectConfig(id, file);
    const detected = fs.existsSync(path.join(home,folder)) || configured || !!exe;
    const wb = id === 'workbuddy';
    const auth = wb && !!process.env.AIHOME_WORKBUDDY_CLIENT_ID && !!process.env.AIHOME_WORKBUDDY_CLIENT_SECRET;
    return {
      id, label, executable: exe, configured, detected,
      version: probe && !wb && id !== 'cc-switch' ? await localVersion(exe,command) : null,
      account: wb && linked ? 'linked' : auth ? 'authorization' : 'unknown',
      model: data.model, provider: data.provider,
      status: data.invalid ? 'invalid' : wb && auth && !linked ? 'authorization' : wb && linked ? 'detected' :
        !detected ? 'missing' : wb && !auth ? 'needsConfig' : exe ? 'detected' : 'unknown',
      capabilities: {
        run: wb ? linked : !!exe && (process.platform === 'win32' ? ['codex','dsh','opencode'] : ['claude-code','hermes','codex','dsh','opencode']).includes(id),
        preview: id === 'codex' && !!exe, configure: ['codex','opencode','claude-code'].includes(id),
        skills: ['codex','workbuddy','opencode','claude-code','hermes'].includes(id), usage: !wb,
      },
    };
  }));
}
