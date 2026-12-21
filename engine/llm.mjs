import { runClaude } from './claude.mjs';

// Talks to Claude, Gemini, Groq and OpenRouter. All return parsed JSON that follows the given schema.

export class QuotaError extends Error {}   // a limit that won't clear within a few minutes
export class DownError extends Error {}    // service unreachable or failing
class BadReply extends Error {}
/** True when trying again later may help: limits, outages, and requests that only the busy models can handle. */
export const isPassing = e => e instanceof QuotaError || e instanceof DownError || e instanceof BadReply || [401, 402, 403, 404, 413].includes(e.status);

const MAX_WAIT_S = 90;
const SLOW_FAIL_MS = 20_000; // a model that took this long just to fail is overloaded, so it is not asked twice
const REST_MS = 10 * 60_000; // a failing or used-up model is skipped for this long

const PROVIDERS = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    headers: key => ({ 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' }),
    body: (model, { system, prompt, schema }) => ({
      model, input: `${system}\n\n${prompt}`,
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
    text: r => r.output_text ?? (r.steps ?? []).filter(s => s.type === 'model_output')
      .flatMap(s => s.content ?? []).filter(c => c.type === 'text').map(c => c.text).join(''),
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, { system, prompt, schema, name = 'reply', strict = false, maxTokens = 3000 }) => ({
      model, ...(model.includes('gpt-oss') && { reasoning_effort: 'medium' }), max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name, strict, schema } },
    }),
    text: r => r.choices?.[0]?.message?.content ?? '',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, { system, prompt, schema, name = 'reply' }) => ({
      model, max_tokens: 12000, // includes the model's thinking
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
      response_format: { type: 'json_schema', json_schema: { name, strict: false, schema } }, provider: { require_parameters: true },
    }),
    text: r => r.choices?.[0]?.message?.content ?? '',
  },
};

const waitSeconds = (res, body) => {
  const header = parseFloat(res.headers.get('retry-after'));
  if (header >= 0) return header;
  const m = body.match(/"retryDelay":\s*"([\d.]+)s"/) ?? body.match(/(?:try again|retry) in ([\d.]+)s/i);
  return m ? parseFloat(m[1]) : null;
};

export function createAsk({ keys, settings, fetch = globalThis.fetch, sleep = s => new Promise(r => setTimeout(r, s * 1000)), log = () => {}, claude = runClaude }) {
  const redact = s => Object.values(keys).filter(Boolean).reduce((t, k) => t.split(k).join('[key]'), String(s));

  async function callModel(provider, model, request) {
    if (provider === 'claude') {
      const r = await claude(model, request);
      if (r.value) return r.value;
      throw new (r.limit ? QuotaError : DownError)(`claude (${model}): ${redact(r.problem)}`);
    }
    const p = PROVIDERS[provider];
    let badReplies = 0;
    for (let attempt = 1; ; attempt++) {
      let res, body;
      const asked = Date.now(), slow = () => Date.now() - asked > SLOW_FAIL_MS;
      try {
        res = await fetch(p.url, {
          method: 'POST', signal: AbortSignal.timeout(180_000),
          headers: { 'Content-Type': 'application/json', ...p.headers(keys[provider]) },
          body: JSON.stringify(p.body(model, request)),
        });
        body = await res.text();
      } catch (e) {
        if (attempt >= 2 || slow()) throw new DownError(`${provider} (${model}) can't be reached: ${redact(e.message)}`);
        await sleep(2 ** attempt);
        continue;
      }
      if (res.ok) {
        try {
          const value = JSON.parse(p.text(JSON.parse(body)));
          if (value && typeof value === 'object') return value;
        } catch { /* handled below */ }
        if (++badReplies > 1) throw new BadReply(`${provider} (${model}) sent an unreadable reply twice`);
        continue;
      }
      const why = redact(body).slice(0, 400);
      if (res.status === 429) {
        const wait = waitSeconds(res, body);
        if (attempt >= 5 || wait > MAX_WAIT_S || (wait === null && /per ?day|daily/i.test(body)))
          throw new QuotaError(`${provider} (${model}) limit reached: ${why}`);
        await sleep((wait ?? 20) + 1);
      } else if (res.status >= 500) {
        if (attempt >= 2 || slow()) throw new DownError(`${provider} (${model}) is failing: ${res.status}`);
        await sleep(5);
      } else if (res.status === 400 && /json_validate_failed/.test(body)) {
        if (++badReplies > 1) throw new BadReply(`${provider} (${model}) could not give a usable reply twice`);
      } else {
        throw Object.assign(new Error(`${provider} (${model}) refused the request: ${res.status} ${why}`), { status: res.status });
      }
    }
  }

  // role is "writer" or "checker". Tries that role's models in turn, skipping ones that just failed unless all did.
  const restUntil = new Map();
  const lastUsed = {};
  async function ask(role, request) {
    const usable = settings.models[role].filter(m => m !== request.avoid && (m.startsWith('claude:') || keys[m.split(':')[0]]));
    if (!usable.length) throw new Error(`No key for any ${role} model. Add it to the .env file.`);
    const rested = usable.filter(m => !(restUntil.get(m) > Date.now()));
    let last;
    for (const entry of rested.length ? rested : usable) {
      const [provider, model] = [entry.slice(0, entry.indexOf(':')), entry.slice(entry.indexOf(':') + 1)];
      try {
        // A backup model gets the most important rules again at the very end, where it follows them best
        const value = await callModel(provider, model, request.recap && provider !== 'claude' ? { ...request, prompt: `${request.prompt}\n\n${request.recap}` } : request);
        lastUsed[role] = entry;
        return value;
      }
      catch (e) {
        last = e;
        // 401, 402, 403: that service's key or plan has a problem. 404: retired. 413: too big for this model's limit. The next model may manage.
        if (!isPassing(e)) throw e;
        if (!(e instanceof BadReply)) restUntil.set(entry, Date.now() + REST_MS);
        log(`  ${entry} unavailable, trying the next model. Reason: ${redact(e.message).replace(/\s+/g, ' ').slice(0, 250)}`);
      }
    }
    throw last;
  }
  ask.lastUsed = role => lastUsed[role]; // e.g. "claude:sonnet"
  return ask;
}
