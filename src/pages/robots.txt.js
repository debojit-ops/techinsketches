// Search engines are welcome. AI training crawlers and whole-site downloaders are asked to stay out (well-behaved ones obey;
// functions/_middleware.js turns away the known downloaders that don't).
export const AI_AND_COPIERS = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'CCBot', 'ClaudeBot', 'anthropic-ai', 'Claude-Web', 'Google-Extended', 'Applebot-Extended',
  'Bytespider', 'PerplexityBot', 'Perplexity-User', 'Meta-ExternalAgent', 'FacebookBot', 'Amazonbot', 'cohere-ai', 'Diffbot', 'Omgilibot', 'Timpibot', 'ImagesiftBot',
  'HTTrack', 'WebCopier', 'WebZIP', 'Offline Explorer', 'Teleport', 'SiteSucker', 'Wget', 'WebReaper', 'WebStripper', 'Zeus'];
export const GET = ({ site }) => new Response(`${AI_AND_COPIERS.map(b => `User-agent: ${b}\nDisallow: /`).join('\n\n')}\n\nUser-agent: *\nAllow: /\n\nSitemap: ${new URL(import.meta.env.BASE_URL.replace(/\/$/, '') + '/sitemap.xml', site ?? 'http://localhost:4321').href}\n`, { headers: { 'Content-Type': 'text/plain' } });
