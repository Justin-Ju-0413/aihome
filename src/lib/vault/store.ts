import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { configDir } from '@/lib/sync/paths';
import { decryptJson, encryptJson } from './crypto';

export const SESSION_TTL_MS = 60 * 60 * 1000;
export type ToolId = 'claude-code' | 'codex' | 'opencode';

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  createdAt: string;
  lastUsedAt?: string;
  configUpdatedAt?: string;
}

export interface VaultData {
  centerBackups?: Array<{ id:string;tool:string;path:string;before:string;after:string;at:number;original:string|null;afterHash:string }>;
  providers: ProviderConfig[];
  activated: Record<ToolId, string | null>;
  lastWritten: Record<string, { path: string; fingerprint: string }>;
}

let sessionPassword: string | null = null;
let expiresAt = 0;

export function emptyVaultData(): VaultData {
  return {
    providers: [],
    activated: { 'claude-code': null, codex: null, opencode: null },
    lastWritten: {},
  };
}

export function vaultFilePath(): string {
  return process.env.AIHOME_VAULT_FILE ?? path.join(configDir(), 'vault.enc');
}

export function vaultExists(): boolean {
  return fs.existsSync(vaultFilePath());
}

export function isUnlocked(): boolean {
  return sessionPassword !== null && Date.now() < expiresAt;
}

export function getKey(): Buffer | null {
  if (!isUnlocked()) return null;
  return Buffer.from(sessionPassword as string, 'utf8');
}

export function touchSession(): void {
  if (sessionPassword) expiresAt = Date.now() + SESSION_TTL_MS;
}

export function unlock(password: string): boolean {
  if (!vaultExists()) {
    sessionPassword = password;
    expiresAt = Date.now() + SESSION_TTL_MS;
    try { writeVault(emptyVaultData()); } catch (error) { lock(); throw error; }
    return true;
  }
  try {
    const env = readEnvelope();
    decryptJson(env, password);
    sessionPassword = password;
    expiresAt = Date.now() + SESSION_TTL_MS;
    return true;
  } catch {
    sessionPassword = null;
    return false;
  }
}

export function lock(): void {
  sessionPassword = null;
  expiresAt = 0;
}

function requireUnlocked(): void {
  if (!isUnlocked()) throw new Error('vault is locked');
}

function readEnvelope(): { salt: string; iv: string; data: string } {
  const raw = fs.readFileSync(vaultFilePath(), 'utf8');
  return JSON.parse(raw) as { salt: string; iv: string; data: string };
}

export function readVault(): VaultData | null {
  if (!vaultExists()) return null;
  requireUnlocked();
  const data = decryptJson<VaultData>(readEnvelope(), sessionPassword as string);
  if (!data || !Array.isArray(data.providers) || typeof data.activated !== 'object') {
    throw new Error('vault 文件损坏或密码错误');
  }
  return data;
}

function protectVaultFile(file: string) {
  if (process.platform !== 'win32') return fs.chmodSync(file, 0o600);
  const bin = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const user = execFileSync(path.join(bin, 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'],
    { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  const sid = user.match(/S-1-[0-9-]+/i)?.[0];
  if (!sid) throw new Error('Could not identify the current Windows account');
  execFileSync(path.join(bin, 'icacls.exe'), [file, '/inheritance:r', '/grant:r', '*' + sid + ':F'],
    { windowsHide: true, timeout: 5000, stdio: 'pipe' });
}

export function writeVault(data: VaultData): void {
  requireUnlocked();
  const env = encryptJson(data, sessionPassword as string);
  const file = vaultFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(tmp, '', { flag: 'wx', mode: 0o600 });
  try {
    protectVaultFile(tmp);
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, ...env }, null, 2));
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function changePassword(oldPassword: string, newPassword: string): void {
  if (!vaultExists()) throw new Error('vault not found');
  const env = readEnvelope();
  const data = decryptJson<VaultData>(env, oldPassword); // throws on wrong old password
  const tmpKey = sessionPassword;
  sessionPassword = newPassword;
  try { writeVault(data); } finally { sessionPassword = tmpKey ?? newPassword; }
}

export function maskKey(key: string): string {
  if (key.length <= 8) return '***';
  return `${key.slice(0, 3)}***${key.slice(-4)}`;
}

export function newProviderId(): string {
  return `p_${randomUUID().slice(0, 8)}`;
}
