import { spawn } from 'node:child_process';
import path from 'node:path';

const GUARD = path.join(import.meta.dirname, 'guard.py');
const MAX_OUTPUT = 4000;

// Returns { ok, output, error }. The snippet gets no environment variables, so it can never see API keys.
export function runPython(code, { timeoutMs = /\b(numpy|pandas)\b/.test(code) ? 30_000 : 5000, // these two are slow to start
  python = process.env.PYTHON ?? 'python' } = {}) {
  return new Promise(resolve => {
    const env = process.platform === 'win32' ? { SYSTEMROOT: process.env.SYSTEMROOT } : {};
    const child = spawn(python, ['-I', GUARD], { env: { ...env, PATH: process.env.PATH }, windowsHide: true });
    let out = '', err = '', stopped = '';
    const stop = why => { stopped ||= why; child.kill('SIGKILL'); };
    const timer = setTimeout(() => stop('it took too long'), timeoutMs);
    child.stdout.on('data', d => { out += d; if (out.length > MAX_OUTPUT) stop('it printed too much'); });
    child.stderr.on('data', d => { err = (err + d).slice(0, MAX_OUTPUT); });
    child.stdin.on('error', () => {});
    child.on('error', e => { clearTimeout(timer); resolve({ ok: false, output: '', error: `Python could not start: ${e.message}` }); });
    child.on('close', exit => {
      clearTimeout(timer);
      const error = stopped || (exit !== 0 ? err.trim() || `exit code ${exit}` : '');
      resolve({ ok: !error, output: out.replace(/\r/g, '').trimEnd(), error });
    });
    child.stdin.end(code);
  });
}
