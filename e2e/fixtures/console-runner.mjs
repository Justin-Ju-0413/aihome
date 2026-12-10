import { writeFileSync } from 'node:fs';

let task = '';
process.stdin.setEncoding('utf8');
for await (const text of process.stdin) task += text;

const args = process.argv.slice(2);
const provider = args[0] === 'exec' ? 'codex' : 'dsh';
const required = provider === 'codex'
  ? ['exec', '--json', '--sandbox', 'workspace-write', '--skip-git-repo-check', '-']
  : ['--profile', 'headless', '--json', '-'];
if (JSON.stringify(args) !== JSON.stringify(required)) {
  console.error('Unexpected fixture invocation');
  process.exitCode = 1;
} else if (task.includes('console-fixture-wait')) {
  console.log(JSON.stringify({ type: 'fixture.ready', provider }));
  setInterval(() => {}, 30_000);
} else {
  writeFileSync('record.txt', `Updated by ${provider}\n`, 'utf8');
  console.log(JSON.stringify({ type: 'fixture.reply', text: `CLI reply from ${provider}` }));
}
