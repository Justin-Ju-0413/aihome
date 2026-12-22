import { writeFileSync, existsSync } from 'node:fs';

let task = '';
process.stdin.setEncoding('utf8');
for await (const text of process.stdin) task += text;

const args = process.argv.slice(2);
const provider = args[0] === 'exec' ? 'codex' : 'dsh';
const preview = args.includes('workspace-write');
const required = provider === 'codex'
  ? ['exec', '--json', '--sandbox', preview ? 'workspace-write' : 'read-only', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '-']
  : ['--profile', 'headless', '--json', '-'];
if (JSON.stringify(args) !== JSON.stringify(required)) {
  console.error('Unexpected fixture invocation');
  process.exitCode = 1;
} else if (preview) {
  if (!process.cwd().includes('aihome-preview-') || !existsSync('record.txt')) throw Error('Expected isolated project');
  if (task.includes('structured-sample')) {
    const text = JSON.stringify({ summary: 'A structured response', files: [{ path: 'record.txt', content: 'structured candidate' }] });
    console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }));
  } else {
    writeFileSync('record.txt', 'Reviewed change\n');
    writeFileSync('new.txt', 'Proposed addition\n');
    console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Two changes for review' } }));
  }
  console.log(JSON.stringify({ type: 'turn.completed' }));
} else if (task.includes('console-fixture-wait')) {
  console.log(JSON.stringify({ type: 'fixture.ready', provider }));
  setInterval(() => {}, 30_000);
} else {
  if (provider === 'codex') {
    console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'CLI reply from codex' } }));
    console.log(JSON.stringify({ type: 'turn.completed' }));
  } else {
    writeFileSync('record.txt', `Updated by ${provider}\n`, 'utf8');
    console.log(JSON.stringify({ type: 'fixture.reply', text: 'CLI reply from dsh' }));
  }
}
