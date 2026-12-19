// The landing page journey: everything the message passes, in world units (the stage is 1000 units high).
export const PATH = 'M96 660 C330 560 560 690 900 690 S1640 700 1820 560 S2100 450 2230 470 C2520 510 2760 560 2980 700 S3250 872 3480 872 L4120 872 C4440 872 4560 700 4860 668 S5300 690 5560 690 S6400 560 6880 640';
export const STOPS = [900, 2230, 3800, 5500, 6880];
export const END = 6880;

export const phoneYou = S => {
  S.D.person(-60, 0, 1.5);
  S.D.phone(96, 40, 0.5, 8);
  S.line(0, 60, 62, 44, { strokeWidth: 6 });
};
export const lockPhone = S => { S.D.phone(0, 0, 1.15); S.D.lock(0, -62, 0.9); };
export const friend = S => {
  S.D.phone(-96, 20, 0.95, -6);
  S.D.person(76, 0, 1.5, { up: 1 });
};
export const tower = S => {
  S.path('M-74 180 L0 -120 L74 180', { strokeWidth: 7 });
  S.line(-56, 106, 56, 106); S.line(-38, 34, 38, 34); S.line(-20, -38, 20, -38);
  S.line(-56, 106, 38, 34); S.line(38, 34, -20, -38);
  S.circle(0, -134, 30, { fill: S.C.accent });
  for (const k of [-1, 1]) for (const r of [44, 78]) S.path(`M${k * r} ${-134 - r * 0.7} Q${k * r * 1.55} -134 ${k * r} ${-134 + r * 0.7}`, { strokeWidth: 6 });
};
export const datacentre = S => {
  S.box(-250, -150, 500, 320, { r: 10, fill: S.white, strokeWidth: 6 });
  S.path('M-276 -150 L-230 -206 H230 L276 -150 Z', { fill: S.C.hl, strokeWidth: 6 });
  for (const x of [-165, 0, 165]) S.D.server(x, 20, 0.68);
};
export const house = S => { S.D.house(0, 30, 180, 150); S.box(-24, 40, 46, 66, { r: 4, fill: S.C.tint }); S.box(38, 10, 36, 34, { r: 4, fill: S.C.hl }); };
export const block = n => S => {
  const w = [130, 160, 110][n % 3], h = [300, 220, 380][n % 3];
  S.box(-w / 2, -h / 2, w, h, { r: 4, fill: S.white });
  for (let y = -h / 2 + 34; y < h / 2 - 40; y += 56) for (let x = -w / 2 + 28; x < w / 2 - 20; x += 38) S.box(x, y, 18, 26, { r: 2, strokeWidth: 2.5, fill: (x + y + n) % 3 ? S.C.tint : S.C.hl });
};
export const cloud = S => S.path('M-120 46 C-200 46 -188 -22 -118 -20 C-112 -92 10 -104 34 -44 C84 -78 160 -40 130 4 C176 12 168 48 120 46 Z', { fill: S.white, strokeWidth: 4 });
export const hill = S => S.path('M-420 130 Q-260 -110 -70 20 Q80 -190 420 130 Z', { fill: S.C.hl, strokeWidth: 4 });
export const tree = S => { S.line(0, 100, 0, 10, { strokeWidth: 8 }); S.path('M-60 20 C-110 -10 -70 -70 -36 -62 C-30 -120 46 -116 44 -62 C92 -60 96 14 54 20 Z', { fill: S.C.hl }); };
export const ship = S => {
  S.path('M-170 10 H170 L130 74 H-136 Z', { fill: S.C.accent, strokeWidth: 5 });
  S.box(-96, -52, 66, 58, { r: 4, fill: S.white }); S.box(-22, -30, 58, 36, { r: 2, fill: '#ffe08a' }); S.box(40, -30, 58, 36, { r: 2, fill: S.C.hl }); S.box(6, -66, 58, 34, { r: 2, fill: '#ff9fb0' });
  S.line(-64, -56, -64, -92, { strokeWidth: 6 });
};
export const fish = n => S => {
  const f = ['#ffe08a', '#ff9fb0', '#fffefa'][n % 3];
  S.path('M-54 0 Q-6 -46 50 0 Q-6 46 -54 0 Z', { fill: f }); S.path('M48 0 L84 -28 L78 28 Z', { fill: f });
  S.circle(-28, -8, 8, { fill: S.INK, strokeWidth: 3 }); S.path('M-4 -14 Q8 0 -4 14', { strokeWidth: 3 });
};
export const weed = S => { for (const k of [-40, 0, 38]) S.path(`M${k} 120 Q${k - 34} 70 ${k} 30 T${k} ${-60 - k}`, { stroke: '#178a55', strokeWidth: 11 }); };
export const grass = S => { for (const [x, h, b] of [[-96, 62, -26], [-84, 92, -6], [-70, 66, 20], [34, 70, -24], [48, 104, 4], [62, 74, 26]]) S.path(`M${x} 70 Q${x + b * 0.2} ${70 - h * 0.6} ${x + b} ${70 - h}`, { strokeWidth: 7 }); S.circle(-84 - 6, -26, 26, { fill: '#ff9fb0' }); S.circle(52, -38, 30, { fill: S.C.hl }); };
export const bubbles = S => { for (const [x, y, d] of [[0, 60, 30], [26, 8, 20], [-12, -40, 42], [18, -96, 24]]) S.circle(x, y, d, { fill: S.white, strokeWidth: 3 }); };
export const sun = S => { S.circle(0, 0, 150, { fill: S.white, strokeWidth: 5 }); for (let a = 0; a < 12; a++) { const r = a * Math.PI / 6; S.line(Math.cos(r) * 98, Math.sin(r) * 98, Math.cos(r) * 132, Math.sin(r) * 132, { strokeWidth: 8 }); } };
