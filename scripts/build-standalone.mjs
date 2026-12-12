import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
execFileSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
  env: { ...process.env, AIHOME_BUILD_STANDALONE: '1' },
  stdio: 'inherit',
});
await import('./copy-standalone-assets.mjs');
