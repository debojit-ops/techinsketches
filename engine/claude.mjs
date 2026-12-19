// Uses the Claude Code app signed in on this computer, so posts are written on the owner's own Claude plan.
// Claude only gets text in and gives JSON back: no tools, files, plugins or saved sessions.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

// Keys for other services stay out, and without ANTHROPIC_API_KEY it can't bill an API account by accident.
// CLAUDECODE is set when this is started from inside Claude Code and would confuse the new session.
export const cleanEnv = env => Object.fromEntries(Object.entries(env).filter(([k]) =>
  !/^(GEMINI|GROQ|GOOGLE|OPENROUTER)_API_KEY/.test(k) && !['INSTAGRAM_TOKEN', 'GITHUB_TOKEN', 'IMAGES_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT'].includes(k))
  .map(([k, v]) => [k, k === 'CLAUDE_CODE_OAUTH_TOKEN' ? v.replace(/\s+/g, '') : v])); // a token copied from a terminal can contain line breaks

export const claudeArgs = (model, { system, schema }) => [
  '-p', '--model', model, '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--system-prompt', system,
  '--tools', '', '--safe-mode', '--strict-mcp-config', '--no-session-persistence',
];

// Resolves to { value } or { problem, limit }. Never rejects: any failure just means "use the next model".
export function runClaude(model, request, { command = 'claude', timeoutMs = 300_000, start = spawn } = {}) {
  return new Promise(resolve => {
    const child = start(command, claudeArgs(model, request), { cwd: tmpdir(), env: cleanEnv(process.env), windowsHide: true });
    let out = '', err = '', late = false;
    const timer = setTimeout(() => { late = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.stdin.on('error', () => {});
    child.on('error', e => { clearTimeout(timer); resolve({ problem: `Claude Code could not start: ${e.message}`, limit: false }); });
    child.on('close', () => { clearTimeout(timer); resolve(late ? { problem: 'Claude took too long', limit: false } : readReply(out, err)); });
    child.stdin.end(request.prompt);
  });
}

export function readReply(out, err = '') {
  let r;
  try { r = JSON.parse(out); } catch { /* explained below */ }
  if (Array.isArray(r)) r = r.findLast(x => x.type === 'result');
  if (r && !r.is_error && r.structured_output && typeof r.structured_output === 'object') return { value: r.structured_output };
  const problem = String(r?.result || r?.subtype || err.trim() || out.trim() || 'no reply').slice(0, 300);
  return { problem, limit: r?.api_error_status === 429 || /\blimit\b/i.test(problem) };
}
