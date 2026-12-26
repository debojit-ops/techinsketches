// The field of tech a lesson truly belongs to, shown as the tag on its sketch. This is not the roadmap or the series it is part of.
// The first line that fits wins, so the narrow ones come first. "domain" in a lesson's file overrides it.
const RULES = [
  ['Career', /resume|\bcv\b|cover letter|linkedin|github profile|tell me about yourself|work experience|\bhr questions|an interview\b|coding tests|what an? .*(developer|engineer|analyst) .*do|portfolio/],
  ['Python', /^python|numpy|jupyter/],
  ['Data', /pandas|plotting|data analy/],
  ['Maths', /vectors, matrices|variance|probability|0s and 1s|0\.1 \+ 0\.2|random number/],
  ['VR', /\bvr\b|3dof|headset|hand tracking|motion sickness|immersive|distance in 3d|hands, eyes and voice|frame rate/],
  ['AR', /\bar\b|arcore|plane detection|anchors|lighting estimation|webxr|\bxr\b/],
  ['3D', /\b3d\b|meshes|field of view|rotations|unity|scenes, objects|input and movement|physics/],
  ['Docker', /docker|container|kubernetes/],
  ['Git', /\bgit\b|\bbranch|\bdiffs?\b/],
  ['Security', /encryption|hashing|authenti|authoriz|https\b(?! adds)|\bvpn|captcha|injection and how|owasp|security basics|secrets|fingerprint|one-time password|privacy: |permission/],
  ['Database', /\bsql|database|\bindex|\bacid\b|replication|shard|primary key|consistency|leader and followers/],
  ['System Design', /^design an? |^a routine|cap theorem|consensus|caching|rate limit|queue|background workers|idempoten|retries|stateless|^(?!.*grpc).*microservices|millions of visitors/],
  ['APIs', /\bapis?\b(?!.*webxr)|\brest (?!, )(means|vs|api)|grpc/],
  ['Cloud', /cloud|\bcdns?\b|load balancer|horizontal scaling|free host/],
  ['DevOps', /ci\/cd|\bslos?\b|logs|github actions/],
  ['Web', /cookies/],
  ['AI', /\bai\b|model|neuron|backprop|gradient|pytorch|\bcnns?\b|\bgpus?|supervised|test splits|test sets|regression|overfitting|precision|token|embedding|\brag\b|prompt|evaluation|data drift|claude|subagent|\bmcp\b|slash commands|session|codebase|autocorrect/],
  ['Networking', /\btcp|\budp|\bdns|latency|bluetooth|wi-?fi|crosses oceans|video streaming|internet/],
  ['Web', /website|browser|\bhttp|html|javascript|react|client and server|search engine|accessibility/],
  ['Algorithms', /big o|\bbfs|linked list|brackets|two numbers|binary search|fibonacci|hash table|qr code|zip file/],
  ['Computers', /process vs|mutex|concurrency|deadlock|restarting|deleted files/],
  ['Payments', /\bupi\b|tap to pay/],
  ['Hardware', /batter|dark mode|\bgps\b|headphones|keyboard|phone gets hot|sensor/],
  ['Audio', /shazam/],
  ['Programming', /compiler|heap|\bbug|debug|test|error/],
];
const BY_ROADMAP = { 'ai-ml-developer': 'AI', 'claude-code': 'AI', 'vibe-coding-developer': 'AI', 'system-design': 'System Design', 'ar-vr-developer': 'VR' };
/** topic and title are read, and the roadmap only when neither says enough. */
export function domainOf({ domain, topic = '', title = '', roadmap }) {
  if (domain) return domain;
  for (const text of [topic, title]) { const hit = RULES.find(([, words]) => words.test(text.toLowerCase())); if (hit) return hit[0]; }
  return BY_ROADMAP[roadmap] ?? 'Tech';
}
