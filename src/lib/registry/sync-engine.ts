import fs from 'node:fs';
import path from 'node:path';
import type { Registry } from './registry';
import { getRegistryDir, slugify } from './registry';
import { isManagedLink } from './adapters';

export function getSkillsDir(): string {
  return path.join(getRegistryDir(), 'skills');
}

export type SyncResult = {
  skillId: string;
  platform: string;
  status: 'synced' | 'skipped' | 'failed' | 'conflict' | 'removed';
  detail: string;
};

type SyncOpts = { dryRun?: boolean; platform?: string; skillId?: string };

/** 目标存在判断：lstat 不跟随链接，悬空 symlink 也视为存在（交由 relink/doctor 处理） */
function pathExists(target: string): boolean {
  try {
    fs.lstatSync(target);
    return true;
  } catch {
    return false;
  }
}

export function syncSkills(reg: Registry, opts: SyncOpts = {}): SyncResult[] {
  const results: SyncResult[] = [];
  const skillsDir = getSkillsDir();
  const platforms = reg
    .listPlatforms()
    .filter((p) => p.enabled === 1 && (!opts.platform || p.name === opts.platform));

  const skills = reg.listSkills().filter((s) => !opts.skillId || s.id === opts.skillId);

  for (const skill of skills) {
    const canonical = path.join(skillsDir, skill.id);
    if (!fs.existsSync(canonical)) continue;

    for (const platform of platforms) {
      const target = path.join(platform.install_dir, skill.id);
      const exists = pathExists(target);

      if (exists) {
        const linked = reg.getSyncState(skill.id, platform.name)?.status === 'linked' && isManagedLink(target, canonical);
        const detail = linked ? 'Already linked' : 'Unmanaged file, directory or link. Resolve manually.';
        if (!linked && !opts.dryRun) reg.setSyncState(skill.id, platform.name, 'conflict', detail);
        results.push({ skillId: skill.id, platform: platform.name, status: linked ? 'skipped' : 'conflict', detail });
      } else if (opts.dryRun) {
        results.push({ skillId: skill.id, platform: platform.name, status: 'synced', detail: '[dry-run] Would create link' });
      } else {
        try {
          fs.mkdirSync(platform.install_dir, { recursive: true });
          fs.symlinkSync(path.resolve(canonical), target, process.platform === 'win32' ? 'junction' : 'dir');
          reg.setSyncState(skill.id, platform.name, 'linked');
          results.push({ skillId: skill.id, platform: platform.name, status: 'synced', detail: `Linked -> ${canonical}` });
        } catch (e) {
          reg.setSyncState(skill.id, platform.name, 'failed', String(e));
          results.push({ skillId: skill.id, platform: platform.name, status: 'failed', detail: String(e) });
        }
      }
    }
  }
  return results;
}

export function removeSkillFromPlatform(reg: Registry, skillId: string, platform: string): SyncResult {
  const platformRow = reg.listPlatforms().find((p) => p.name === platform);
  if (!platformRow) return { skillId, platform, status: 'failed', detail: 'Platform not registered' };
  const target = path.join(platformRow.install_dir, skillId);

  const exists = pathExists(target);
  if (!exists) return { skillId, platform, status: 'skipped', detail: 'Not installed' };

  if (!fs.lstatSync(target).isSymbolicLink()) {
    return { skillId, platform, status: 'failed', detail: 'Real directory — refusing to remove' };
  }

  if (reg.getSyncState(skillId, platform)?.status !== 'linked' || !isManagedLink(target, path.join(getSkillsDir(), skillId))) {
    return { skillId, platform, status: 'conflict', detail: 'Not a registry-owned link' };
  }
  try {
    fs.unlinkSync(target);
    reg.setSyncState(skillId, platform, 'removed');
    return { skillId, platform, status: 'removed', detail: 'Link removed' };
  } catch (e) {
    reg.setSyncState(skillId, platform, 'failed', String(e));
    return { skillId, platform, status: 'failed', detail: String(e) };
  }
}

// Windows Node 22 can terminate inside recursive cpSync across volumes.
function copySkillTree(src: string, dest: string): void {
  if (fs.lstatSync(dest).isSymbolicLink()) throw new Error('Unsafe registry destination');
  for (const item of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, item.name);
    const to = path.join(dest, item.name);
    if (item.isSymbolicLink()) continue;
    const existing = fs.lstatSync(to, { throwIfNoEntry: false });
    if (existing?.isSymbolicLink() || (existing?.isFile() && existing.nlink > 1)) throw new Error('Unsafe registry link');
    if (item.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copySkillTree(from, to);
    } else if (item.isFile()) fs.copyFileSync(from, to);
  }
}

export function importSkill(reg: Registry, opts: { name: string; sourcePath: string }): { id: string } {
  // 路径收敛：源必须存在且是技能目录（含 SKILL.md），否则拒绝，避免任意路径导入
  const src = path.resolve(opts.sourcePath);
  if (!pathExists(src)) throw new Error('Source path does not exist: ' + src);
  if (!fs.lstatSync(src).isDirectory() || !fs.lstatSync(path.join(src, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Source is not a skill directory (missing SKILL.md): ' + src);
  }
  const base = slugify(opts.name) || 'skill';
  // 同名已存在 -> 幂等复用其 canonical 目录；slug 被其他技能/残留目录占用 -> 消歧后缀
  const sameName = reg.listSkills().find((s) => s.name === opts.name);
  if(sameName&&pathExists(path.join(getSkillsDir(),sameName.id))){
    const original=path.join(getSkillsDir(),sameName.id);
    const tracked=(folder:string):string[]=>fs.readdirSync(folder,{withFileTypes:true})
      .filter(e=>!e.isSymbolicLink()).flatMap(e=>e.isDirectory()
        ? tracked(path.join(folder,e.name)).map(f=>path.join(e.name,f)):[e.name]).sort();
    if(!fs.lstatSync(original).isDirectory())throw new Error('Registry entry conflict');
    const files=tracked(original);
    if(JSON.stringify(files)!==JSON.stringify(tracked(src)) ||
      files.some(file=>!fs.readFileSync(path.join(original,file)).equals(fs.readFileSync(path.join(src,file)))))
      throw new Error('A different version already exists. Import under a new name.');
    return {id:sameName.id};
  }
  let id=sameName?.id??base;
  if(!sameName){
    let n = 2;
    while (reg.listSkills().some((s) => s.id === id) || pathExists(path.join(getSkillsDir(), id))) {
      id = base + '-' + n++;
    }
  }
  const dest = path.join(getSkillsDir(), id);
  fs.mkdirSync(dest, { recursive: true });
  const relative = path.relative(fs.realpathSync(src), fs.realpathSync(dest));
  if (!relative || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..')) throw new Error('Registry nested inside source');
  copySkillTree(src, dest);
  reg.addSkill({ name: opts.name, description: '', source_dir: dest });
  return { id };
}
