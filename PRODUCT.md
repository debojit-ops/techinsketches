# Tech in Sketches: the learning website

- **What:** a free public website where each tech idea is a beginner lesson with hand-drawn sketches. Instagram @techinsketches covers the same topics in a shorter form.
- **Who:** people brand new to tech, CS students and curious people, mostly on phones, often arriving from Instagram.
- **Job:** understand one idea from zero in a few minutes, then want another one.
- **Principles:** guess first, then see the answer. Draw before you explain. Plain words. No sign-up.
- **Content:** every file in `content/lessons` is one lesson. GitHub looks every hour (`.github/workflows/update.yml`) and adds a lesson when its turn has come (10 a day until there are 150, then 2 a day, led by interview and career topics): `scripts/plan.mjs` picks a topic from `content/topics.json` (and asks for new ideas when few are left), one AI writes it, plain code checks length, sentences and code output, and a different AI checks the facts and reads it as a beginner. `content/missed.json` lists topics that could not be written (2 tries). `content/paths.json` holds the learning paths. Sketch Studio sends messages through the workflow input `studio`: `scripts/control.mjs` carries them out, and keeps `content/control.json` (paused, pace, what happened), `content/index.json` (a short list of lessons) and `content/hidden/` (lessons taken down).
- **Hosting:** Cloudflare Pages at techinsketches.pages.dev, published by `scripts/publish.mjs`. The old GitHub Pages address only redirects. The repository variable `SITE_URL` holds the address. Keys are repository secrets.
- **Engine:** `engine/` draws the sketches and talks to the AI services.
- **Would feel wrong:** a dull documentation site, a course platform, dark "hacker" looks, invented numbers or claims.
- **Look is pinned by the brand:** pen ink on dotted paper, the smiling bulb, five series colours.
