import { lstatSync, unlinkSync } from 'node:fs';
import { isAbsolute } from 'node:path';

// Windows named pipes and Linux abstract sockets disappear on exit. A macOS
// filesystem socket can survive a crash. Never unlink a live or replaced entry.
export async function claimSession(pipe, bind, connect) {
  try {
    await bind();
    return null;
  } catch (error) {
    if (!['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
    const filesystem = process.platform !== 'win32' && isAbsolute(pipe) && error.code === 'EADDRINUSE';
    const before = filesystem && lstatSync(pipe, { throwIfNoEntry: false, bigint: true });
    try {
      return await connect();
    } catch (err) {
      if (!filesystem || !['ECONNREFUSED', 'ENOENT'].includes(err.code)) throw err;
      const current = lstatSync(pipe, { throwIfNoEntry: false, bigint: true });
      if (current) {
        if (err.code !== 'ECONNREFUSED' || !before || !current.isSocket() ||
            current.uid !== BigInt(process.getuid()) || before.dev !== current.dev ||
            before.ino !== current.ino || before.ctimeNs !== current.ctimeNs) throw err;
        unlinkSync(pipe);
      }
      await bind();
      return null;
    }
  }
}
