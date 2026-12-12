import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Next records the physical project directory in its build manifest. Use that
// same directory when starting from a Windows junction or a Unix symlink.
const project = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const next = join(project, 'node_modules', 'next', 'dist', 'bin', 'next');
const server = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', ...process.argv.slice(2)], {
  cwd: project,
  stdio: 'inherit',
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { server.kill(signal); });
}
server.once('error', (err) => {
  console.error('Failed to start AIHome:', err.message);
  process.exitCode = 1;
});
server.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
