/** The web address of a topic. The website and the lesson writer must agree on it. */
export const slugify = s => s.toLowerCase().replace(/==/g, ' equals ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
