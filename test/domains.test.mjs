import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
process.chdir(path.resolve(import.meta.dirname, '..'));
const { topics } = await import('../src/lib/topics.mjs');
const { domainOf } = await import('../src/lib/domains.mjs');

test('every lesson has a tag that fits on a small sketch', () => {
  for (const t of topics) assert.ok(t.domain.length <= 13, `${t.slug}: ${t.domain}`);
});
test('the tag is the real subject, not the roadmap or the series', () => {
  const is = (topic, want, roadmap) => assert.equal(domainOf({ topic, roadmap }), want, topic);
  is('Sharding: splitting data across machines', 'Database', 'system-design'); is('Containers and Kubernetes, the basics', 'Docker', 'system-design');
  is('CDNs for images, video and static files', 'Cloud', 'system-design'); is('Design a chat app', 'System Design', 'system-design');
  is('Neurons, layers and activations', 'AI', 'ai-ml-developer'); is('Vectors, matrices and dot products', 'Maths', 'ai-ml-developer');
  is('ARCore on Android, ARKit on iPhone', 'AR', 'ar-vr-developer'); is('Tracking: 3DoF vs 6DoF', 'VR', 'ar-vr-developer');
  is('REST vs gRPC, and when microservices make sense', 'APIs', 'system-design'); is('Cookies vs sessions', 'Web');
});
test('a topic no rule knows still gets a tag, and a lesson can set its own', () => {
  assert.equal(domainOf({ topic: 'Something new' }), 'Tech'); assert.equal(domainOf({ topic: 'Something new', roadmap: 'ai-ml-developer' }), 'AI');
  assert.equal(domainOf({ topic: 'Neurons', domain: 'Robotics' }), 'Robotics');
});
