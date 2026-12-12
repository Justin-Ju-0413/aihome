import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { createConnection, createServer as createSession } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'));
process.chdir(root);
const host = '127.0.0.1';
const config = resolve(process.env.AIHOME_CONFIG_DIR || '.aihome');
const key = createHash('sha256').update(JSON.stringify([root, homedir(), config])).digest('hex').slice(0, 24);
// Discovery is read-only. Never expose a shutdown endpoint on the web server.
const name = 'aihome-' + key;
const pipe = process.platform === 'win32' ? '\\\\.\\pipe\\' + name :
  process.platform === 'linux' ? '\0' + name : join(tmpdir(), name + '.sock');
const instance = randomUUID();
const tasks = new Set();
process[Symbol.for('aihome.launcher.tasks')] = tasks;
let address;
let handle;
let app;
let input;
let exiting = false;
let requests = 0;

const discovery = createSession(socket => {
  socket.on('error', () => {});
  socket.end(JSON.stringify({ instance, port: address?.port, exiting }) + '\n');
});
const server = createServer(async (request, response) => {
  if (!handle || exiting) {
    response.writeHead(503, { 'Retry-After': '1' }).end();
    return;
  }
  if (request.url === '/api/health') response.setHeader('X-AIHome-Instance', instance);
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  if (mutating) requests++;
  try {
    await handle(request, response);
  } catch (err) {
    console.error('AIHome request failed:', err.message);
    if (!response.headersSent) response.writeHead(500);
    response.end();
  } finally {
    if (mutating) requests--;
  }
});

function listen(listener, options) {
  return new Promise((done, reject) => {
    const fail = err => { listener.off('listening', ready); reject(err); };
    const ready = () => { listener.off('error', fail); done(); };
    listener.once('error', fail).once('listening', ready).listen(options);
  });
}

async function bind(first) {
  for (let port = first; port <= Math.min(first + 9, 65535); port++) {
    try {
      await listen(server, { host, port, exclusive: true });
      if (port !== first) console.log('首选端口不可用，已改用 ' + port + '。其他程序保持运行。');
      return port;
    } catch (err) {
      if (!['EADDRINUSE', 'EACCES'].includes(err.code)) throw err;
    }
  }
  throw new Error('没有可用端口。请设置 AIHOME_PORT 后重试。');
}

function getSession() {
  return new Promise((done, reject) => {
    const client = createConnection(pipe);
    let buffer = '';
    client.setEncoding('utf8');
    client.setTimeout(3000, () => client.destroy(new Error('AIHome session timed out.')));
    client.on('error', reject);
    client.on('data', chunk => {
      buffer += chunk;
      if (buffer.length > 512) client.destroy(new Error('Invalid AIHome session.'));
    });
    client.once('end', () => {
      try { done(JSON.parse(buffer)); } catch (err) { reject(err); }
    });
  });
}

async function healthy(session) {
  const { port, instance: id } = session;
  if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof id !== 'string' || !id) {
    throw new Error('AIHome 尚未就绪，请稍后重试。');
  }
  const origin = 'http://' + host + ':' + port;
  const response = await fetch(origin + '/api/health', { redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (!response.ok || response.headers.get('x-aihome-instance') !== id || !(await response.json()).ok) {
    throw new Error('AIHome 健康检查未通过，未打开浏览器。');
  }
  return origin + (existsSync(join(config, 'config.json')) ? '/console?tab=match' : '/');
}

function show(url, reuse = false) {
  console.log((reuse ? 'AIHome REUSED ' : 'AIHome READY ') + url);
  if (process.env.AIHOME_NO_OPEN === '1' || process.argv.includes('--no-open')) return;
  const [command, args] = process.platform === 'win32'
    ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), ['url.dll,FileProtocolHandler', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  const opener = spawn(command, args, { shell: false, windowsHide: true, stdio: 'ignore', detached: true });
  opener.on('error', () => console.warn('浏览器未能打开，请手动访问 ' + url));
  opener.unref();
}

async function shutdown(code = 0) {
  if (exiting) return;
  if (!code && (tasks.size || requests)) {
    console.log('AIHome BUSY 仍有任务或写入操作进行中。请先停止任务或等待其完成，再输入 Q。');
    return;
  }
  exiting = true;
  input?.close();
  // The HTTP service lives in this process. No background Next child to orphan.
  const timeout = setTimeout(() => process.exit(1), 10_000);
  timeout.unref();
  try {
    if (server.listening) {
      const closed = new Promise(done => server.close(done));
      server.closeIdleConnections();
      await closed;
    }
    await app?.close();
    if (discovery.listening) await new Promise(done => discovery.close(done));
    if (!code) console.log('AIHome STOPPED');
  } catch (err) {
    console.error(err.message);
    code = 1;
  }
  process.exit(code);
}

async function main() {
  const [major, minor, patch] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && (minor < 22 || (minor === 22 && patch < 2)))) {
    throw new Error('使用 Node.js 22.22.2 或更新版本启动 AIHome。');
  }
  const raw = process.env.AIHOME_PORT || '3011';
  if (!/^[1-9]\d{0,4}$/.test(raw) || Number(raw) > 65535) throw new Error('AIHOME_PORT 必须为 1 到 65535 的整数。');
  try {
    await listen(discovery, { path: pipe });
  } catch (err) {
    if (!['EADDRINUSE', 'EACCES'].includes(err.code)) throw err;
    const session = await getSession();
    if (!session.port || session.exiting) {
      console.log('AIHome STARTING 已有一个窗口正在启动或退出，请稍候。');
      return;
    }
    show(await healthy(session), true);
    return;
  }
  if (!existsSync(join(root, 'node_modules/next/package.json'))) throw new Error('首次使用请在项目目录运行 npm ci，再运行 npm run build。');
  const manifest = join(root, '.next/required-server-files.json');
  if (!existsSync(manifest) || !existsSync(join(root, '.next/BUILD_ID')) ||
      JSON.parse(readFileSync(manifest, 'utf8')).config.output === 'standalone') {
    throw new Error('未找到浏览器版构建。请在项目目录运行 npm run build 后重新打开。');
  }
  process.env.NODE_ENV = 'production';
  const port = await bind(Number(raw));
  process.env.PORT = String(port);
  console.log('正在启动 AIHome…');
  const { default: next } = await import('next');
  app = next({ dev: false, dir: root, hostname: host, port });
  await app.prepare();
  handle = app.getRequestHandler();
  const url = await healthy({ instance, port });
  address = { port };
  show(url);
  console.log('在此窗口输入 O 回车重新打开，Q 回车退出。关闭浏览器标签页不会停止服务。');
  input = createInterface({ input: process.stdin, output: process.stdout });
  input.on('line', line => {
    const cmd = line.trim().toLowerCase();
    if (cmd === 'q') void shutdown();
    if (cmd === 'o') void healthy({ instance, port }).then(url => show(url, true)).catch(err => console.error(err.message));
  });
  input.on('SIGINT', () => void shutdown());
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => void shutdown());
main().catch(err => {
  console.error('AIHome: ' + err.message);
  void shutdown(1);
});
