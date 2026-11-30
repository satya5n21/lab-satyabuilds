/** Pre-rendered canvas sprites so per-frame particle drawing stays cheap. */
function sprite(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

export function glowSprite(rgb, size = 64) {
  return sprite(size, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.22, `rgba(${rgb},0.55)`);
    gr.addColorStop(0.55, `rgba(${rgb},0.14)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
}

function starPath(g, cx, cy, outer, inner, points = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = rot + (i * Math.PI) / points;
    g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

/** Four-point twinkle. */
export function sparkleSprite(rgb, size = 64) {
  return sprite(size, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, `rgba(${rgb},0.7)`);
    gr.addColorStop(0.4, `rgba(${rgb},0.12)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff';
    g.beginPath();
    const L = s * 0.48;
    const w = s * 0.07;
    g.moveTo(c, c - L);
    g.quadraticCurveTo(c + w, c - w, c + L, c);
    g.quadraticCurveTo(c + w, c + w, c, c + L);
    g.quadraticCurveTo(c - w, c + w, c - L, c);
    g.quadraticCurveTo(c - w, c - w, c, c - L);
    g.fill();
  });
}

export function heartSprite(size = 64) {
  return sprite(size, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,140,190,0.55)');
    gr.addColorStop(1, 'rgba(255,140,190,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    const k = s / 64;
    g.save();
    g.translate(c, c + 2 * k);
    g.scale(k, k);
    g.beginPath();
    g.moveTo(0, 14);
    g.bezierCurveTo(-22, 0, -16, -18, 0, -8);
    g.bezierCurveTo(16, -18, 22, 0, 0, 14);
    const hg = g.createLinearGradient(0, -16, 0, 14);
    hg.addColorStop(0, '#ffc2dc');
    hg.addColorStop(1, '#ff6fa6');
    g.fillStyle = hg;
    g.fill();
    g.beginPath();
    g.ellipse(-7, -6, 3.2, 2, -0.6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fill();
    g.restore();
  });
}

/** The edible star: warm glow + rounded 5-point star. */
export function foodStarSprite(size = 96) {
  return sprite(size, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,240,180,0.9)');
    gr.addColorStop(0.25, 'rgba(255,214,110,0.45)');
    gr.addColorStop(0.6, 'rgba(255,190,90,0.1)');
    gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    starPath(g, c, c + s * 0.01, s * 0.2, s * 0.09);
    g.lineJoin = 'round';
    g.lineWidth = s * 0.05;
    g.strokeStyle = '#ffd36b';
    const sg = g.createLinearGradient(0, c - s * 0.2, 0, c + s * 0.2);
    sg.addColorStop(0, '#fffbe6');
    sg.addColorStop(1, '#ffcf5c');
    g.fillStyle = sg;
    g.stroke();
    g.fill();
  });
}

export { starPath };
