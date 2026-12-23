import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  isPathWithinWorkspace,
  isExistingPathWithinWorkspace,
  isNewPathWithinWorkspace,
  isWritablePathWithinWorkspace,
  isWorkspaceRootPath,
} from '../path-security';

const dirLink = process.platform === 'win32' ? 'junction' : 'dir';

// Normal Windows accounts can create junctions even when file symlinks are unavailable.
function linkOutside(dir: string, link: string) {
  const outside = path.join(dir, 'outside.txt');
  fs.writeFileSync(outside, 'secret');
  if (process.platform === 'win32') {
    fs.symlinkSync(dir, link, 'junction');
    return link;
  }
  fs.symlinkSync(outside, link, 'file');
  return link;
}

let root: string;
let dir: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'path-sec-'));
  root = path.join(dir, 'workspace');
  fs.mkdirSync(root);
  fs.mkdirSync(path.join(root, 'inner'));
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('isPathWithinWorkspace (lexical)', () => {
  it('accepts paths inside the root', () => {
    expect(isPathWithinWorkspace(path.join(root, 'agent'), [root])).toBe(true);
    expect(isPathWithinWorkspace(path.join(root, 'a', 'b', 'c'), [root])).toBe(true);
    expect(isPathWithinWorkspace(root, [root])).toBe(true);
  });
  it('rejects .. traversal', () => {
    expect(isPathWithinWorkspace(path.join(root, '..', 'evil'), [root])).toBe(false);
    expect(isPathWithinWorkspace(path.join(root, 'a', '..', '..', 'evil'), [root])).toBe(false);
  });
  it('rejects absolute paths outside the root', () => {
    expect(isPathWithinWorkspace('/etc/passwd', [root])).toBe(false);
    expect(isPathWithinWorkspace(os.homedir(), [root])).toBe(false);
  });
  it('rejects sibling prefixes that merely start with the root name', () => {
    // /tmp/x-workspace 不应被 /tmp/x/workspace 的规则放行
    const fakeRoot = path.join(dir, 'x-workspace');
    expect(isPathWithinWorkspace(fakeRoot, [root])).toBe(false);
  });
  it('supports multiple roots', () => {
    const other = path.join(dir, 'other-root');
    fs.mkdirSync(other);
    expect(isPathWithinWorkspace(path.join(other, 'x'), [root, other])).toBe(true);
    expect(isPathWithinWorkspace(path.join(root, 'x'), [other])).toBe(false);
  });
  it('handles unicode names', () => {
    const uni = path.join(root, '智能体-中文字段');
    expect(isPathWithinWorkspace(uni, [root])).toBe(true);
    expect(isPathWithinWorkspace(path.join(uni, '..', '..', '逃逸'), [root])).toBe(false);
  });
});

describe('isExistingPathWithinWorkspace (symlink resolution)', () => {
  it('accepts a real file inside the root', async () => {
    const f = path.join(root, 'ok.md');
    fs.writeFileSync(f, 'x');
    expect(await isExistingPathWithinWorkspace(f, [root])).toBe(true);
  });
  it('rejects a symlink escaping the root', async () => {
    const link = linkOutside(dir, path.join(root, 'link.md'));
    // 词法判定放行（链接本身在 root 内），realpath 后必须拒绝
    expect(isPathWithinWorkspace(link, [root])).toBe(true);
    expect(await isExistingPathWithinWorkspace(link, [root])).toBe(false);
  });
  it('rejects a missing path', async () => {
    expect(await isExistingPathWithinWorkspace(path.join(root, 'nope.md'), [root])).toBe(false);
  });
});

describe('isNewPathWithinWorkspace (parent resolution)', () => {
  it('accepts a new file under an existing parent', async () => {
    // 调用方惯例：先验证 baseDir 存在，再创建其下新目录（route 层如此调用）
    fs.mkdirSync(path.join(root, 'new-agent'));
    expect(await isNewPathWithinWorkspace(path.join(root, 'new-agent', 'SKILL.md'), [root])).toBe(true);
  });
  it('accepts a new file when intermediate parent directories do not exist yet', async () => {
    // 首次导入 marketplace / integration 时目标目录尚不存在，需允许在已授权祖先下创建深层目录
    expect(await isNewPathWithinWorkspace(path.join(root, 'ghost-dir', 'SKILL.md'), [root])).toBe(true);
    expect(await isNewPathWithinWorkspace(path.join(root, 'marketplace-imports', 'tpl-1', 'AGENTS.md'), [root])).toBe(true);
  });
  it('accepts a new file under a symlinked parent that stays inside', async () => {
    const innerReal = path.join(root, 'inner');
    const link = path.join(root, 'inner-link');
    fs.symlinkSync(innerReal, link, dirLink);
    expect(await isNewPathWithinWorkspace(path.join(link, 'new.md'), [root])).toBe(true);
  });
  it('rejects a new file whose parent symlink escapes', async () => {
    const link = path.join(root, 'escape-link');
    fs.symlinkSync(dir, link, dirLink); // 指向 root 之外
    expect(await isNewPathWithinWorkspace(path.join(link, 'new.md'), [root])).toBe(false);
  });
  it('rejects missing descendants under a symlink that escapes the root', async () => {
    const link = path.join(root, 'escape-nested');
    fs.symlinkSync(dir, link, dirLink);
    expect(await isNewPathWithinWorkspace(path.join(link, 'new', 'sub', 'AGENTS.md'), [root])).toBe(false);
  });
  it('accepts missing descendants under an in-root symlinked parent', async () => {
    const link = path.join(root, 'inner-nested-link');
    fs.symlinkSync(path.join(root, 'inner'), link, dirLink);
    expect(await isNewPathWithinWorkspace(path.join(link, 'new', 'sub', 'AGENTS.md'), [root])).toBe(true);
  });
  it('rejects when the nearest existing ancestor is a file', async () => {
    const file = path.join(root, 'ancestor-file.txt');
    fs.writeFileSync(file, 'x');
    expect(await isNewPathWithinWorkspace(path.join(file, 'child.md'), [root])).toBe(false);
  });
  it('rejects a nested new path outside the root', async () => {
    expect(await isNewPathWithinWorkspace(path.join(dir, 'outside', 'nested', 'file.md'), [root])).toBe(false);
  });
});
describe('isWorkspaceRootPath', () => {
  it('detects the root itself', () => {
    expect(isWorkspaceRootPath(root, [root])).toBe(true);
  });
  it('detects a root reachable via .. traversal', () => {
    expect(isWorkspaceRootPath(path.join(root, 'a', '..'), [root])).toBe(true);
  });
  it('rejects nested dirs and other roots', () => {
    expect(isWorkspaceRootPath(path.join(root, 'inner'), [root])).toBe(false);
    const other = path.join(dir, 'other-root');
    fs.mkdirSync(other, { recursive: true });
    expect(isWorkspaceRootPath(other, [root])).toBe(false);
    expect(isWorkspaceRootPath(other, [root, other])).toBe(true);
  });
});

describe('isWritablePathWithinWorkspace (PUT authorization combo)', () => {
  it('rejects an existing symlink escaping the root (combo bypass)', async () => {
    const link = linkOutside(dir, path.join(root, 'writable-link.md'));
    // 旧组合逻辑 isExisting||isNew 会放行 → 越界写；新函数必须拒绝
    expect(isPathWithinWorkspace(link, [root])).toBe(true); // 词法在内
    expect(await isNewPathWithinWorkspace(link, [root])).toBe(true);
    expect(await isWritablePathWithinWorkspace(link, [root])).toBe(false); // 必须拒绝
  });
  it('accepts a real existing file inside root', async () => {
    const f = path.join(root, 'writable-ok.md');
    fs.writeFileSync(f, 'x');
    expect(await isWritablePathWithinWorkspace(f, [root])).toBe(true);
  });
  it('accepts a new file under an existing in-root parent', async () => {
    expect(await isWritablePathWithinWorkspace(path.join(root, 'inner', 'brand-new.md'), [root])).toBe(true);
  });
  it('rejects a new file whose parent symlink escapes', async () => {
    const link = path.join(root, 'writable-escape');
    fs.symlinkSync(dir, link, dirLink);
    expect(await isWritablePathWithinWorkspace(path.join(link, 'new.md'), [root])).toBe(false);
  });
  it('rejects a missing path outside the root', async () => {
    expect(await isWritablePathWithinWorkspace(path.join(dir, 'ghost', 'x.md'), [root])).toBe(false);
  });
});

