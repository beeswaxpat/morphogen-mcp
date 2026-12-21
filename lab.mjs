// Morphogen II shared pure-JS Gray-Scott physics engine and scientific lab.
// Zero Node-only imports so the exact same code runs in Cloudflare Workers,
// GitHub Actions, the static site generator and morphogen-mcp.

export const BOX = { F0: 0.004, F1: 0.09, k0: 0.036, k1: 0.072 };
export const EXTENDED_BOX = { F0: 0.004, F1: 0.25, k0: 0.010, k1: 0.078 };
export const LABELER_SPEC = {
  active_threshold: "B > 0.2 (4-connected periodic bodies)",
  arena_grid: "W=96, H=72, steps=3200, seed=1 (7 drops)",
  rules: {
    DEAD: "bodies === 0",
    FILLED: "coverage >= 0.60",
    SPOTS: "coverage < 0.60 and (coverage / bodies) < (150 / 12288) and bodies >= 10",
    SPARSE: "coverage < 0.60 and (coverage / bodies) < (150 / 12288) and bodies < 10",
    MAZE: "otherwise (large connected stripes/worms with coverage/bodies >= 150/12288)",
  },
};

export const PLACES = {
  spots:     [0.030,  0.062],
  mitosis:   [0.0367, 0.0649],
  labyrinth: [0.0545, 0.062],
  worms:     [0.078,  0.061],
  gliders:   [0.062,  0.0609],
  spirals:   [0.0155, 0.0495],
  holes:     [0.040,  0.0585],
  flat:      [0.060,  0.050],
  dead:      [0.030,  0.069],
};

export const PLACE_META = {
  spots:     { what: 'solitary spots that divide when there is room', pearson: 'lambda / mu', note: 'Isolated B-rich domes sit in a sea of substrate A. When two spots drift apart enough for fresh A to pool between them, a spot elongates and pinches in two.', questions: ['q-mitosis', 'q-hysteresis', 'q-alive'] },
  mitosis:   { what: 'cells splitting, over and over', pearson: 'lambda', note: 'Sitting near the upper edge of the living crescent, spots continuously stretch into dumbbells and divide until crowding halts further mitosis.', questions: ['q-mitosis', 'q-predict'] },
  labyrinth: { what: 'stripes that fold until they fill the field', pearson: 'kappa / eta', note: 'Meandering coral ridges branch and bend to maintain a preferred Turing wavelength, quickly aligning if diffusion becomes anisotropic.', questions: ['q-hysteresis', 'q-aniso', 'q-predict'] },
  worms:     { what: 'short worms that grow from their tips', pearson: 'eta / theta', note: 'High feed rate near the eastern horn of the crescent. Short filaments creep outward from active tips and occasionally shed spots.', questions: ['q-edge', 'q-aniso'] },
  gliders:   { what: 'U-skate world: shapes that travel', pearson: 'U-skate', note: 'Robert Munafo named this narrow pocket U-skate world. Asymmetric crescent solitons glide across the periodic domain and interact on collision.', questions: ['q-predict', 'q-alive'] },
  spirals:   { what: 'turbulence, spirals, nothing settles', pearson: 'beta / alpha', note: 'Low feed and kill near the western tail of the crescent. Wave fronts curl into rotating spirals that constantly collide, annihilate and re-nucleate.', questions: ['q-chaos', 'q-predict'] },
  holes:     { what: 'a full field with dark holes in it', pearson: 'iota / rho', note: 'Inverted spots: chemical B dominates the background while circular A-rich voids sit inside it. Poking holes here nucleates concentric fingerprint rings.', questions: ['q-rings', 'q-predict'] },
  flat:      { what: 'everything, everywhere, the same', pearson: 'red state', note: 'Deep below the saddle-node curve where the upper uniform state is stable. The entire field saturates smoothly with B unless holes are punched.', questions: ['q-rings'] },
  dead:      { what: 'nothing survives here', pearson: 'blue state', note: 'Above the upper existence threshold where kill rate overwhelms autocatalysis. Any B seed decays to zero and only fresh A remains.', questions: ['q-edge', 'q-alive', 'q-memory'] },
};

const RAMP = ' .:-=+*#@';
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function nearestPlace(F, k, maxDist = 0.12) {
  let best = null, bd = Infinity;
  for (const [n, [pf, pk]] of Object.entries(PLACES)) {
    const d = Math.hypot((pf - F) / (BOX.F1 - BOX.F0), (pk - k) / (BOX.k1 - BOX.k0));
    if (d < bd) { bd = d; best = n; }
  }
  return bd < maxDist ? best : null;
}

export function nearestPlaceAny(F, k) {
  let best = 'spots', bd = Infinity;
  for (const [n, [pf, pk]] of Object.entries(PLACES)) {
    const d = Math.hypot((pf - F) / (BOX.F1 - BOX.F0), (pk - k) / (BOX.k1 - BOX.k0));
    if (d < bd) { bd = d; best = n; }
  }
  return { place: best, dist: +bd.toFixed(4) };
}

export function saddleFeature(F, k) {
  const ksn = Math.sqrt(F) / 2 - F;
  const delta = k - ksn;
  const disc = 1 - 4 * (F + k) * (F + k) / F;
  if (disc < 0) return { k_sn: +ksn.toFixed(5), delta: +delta.toFixed(5), upper_state: false };
  const b = (1 + Math.sqrt(disc)) / (2 * (F + k) / F);
  const a = (F + k) / b;
  const J11 = -b * b - F, J12 = -2 * (F + k), J21 = b * b, J22 = F + k;
  const tr = J11 + J22, det = J11 * J22 - J12 * J21;
  const s = 0.5 * J11 + J22;
  const turing = s > 0 && (det - s * s / 2) < 0;
  return { k_sn: +ksn.toFixed(5), delta: +delta.toFixed(5), upper_state: true, a_up: +a.toFixed(4), b_up: +b.toFixed(4), hopf: tr > 0, turing };
}

// A new field: glyph rows (# on; space or . off) painted in the middle, or seven round drops.
export function seedField(W, H, rand, stamp) {
  const A = new Float32Array(W * H).fill(1), B = new Float32Array(W * H);
  if (stamp && stamp.length) {
    const rows = stamp.slice(0, 24).map(r => String(r).slice(0, 24));
    const w = Math.max(1, ...rows.map(r => r.length)), h = rows.length, sc = 2;
    const ox = Math.floor(W / 2 - w * sc / 2), oy = Math.floor(H / 2 - h * sc / 2);
    rows.forEach((r, y) => [...r].forEach((c, x) => {
      if (c === ' ' || c === '.') return;
      for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) {
        B[((oy + y * sc + dy + H) % H) * W + (ox + x * sc + dx + W) % W] = 0.5;
      }
    }));
  } else {
    for (let i = 0; i < 7; i++) {
      const cx = W * (0.1 + 0.8 * rand()), cy = H * (0.1 + 0.8 * rand());
      for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
        const d = Math.hypot(x, y); if (d > 5) continue;
        B[((Math.round(cy) + y + H) % H) * W + (Math.round(cx) + x + W) % W] = 0.5;
      }
    }
  }
  for (let i = 0; i < B.length; i++) B[i] = Math.min(1, B[i] + 0.01 * rand());
  return { W, H, A, B, step: 0 };
}

export function stepField(f, F, k, n, opts) {
  const { W, H } = f; let { A, B } = f;
  let A2 = new Float32Array(W * H), B2 = new Float32Array(W * H);
  const an = opts && opts.aniso ? clamp(+opts.aniso, 0, 0.6) : 0;
  const ang = opts && opts.angle != null ? +opts.angle : 0;
  const nx = Math.cos(ang), ny = Math.sin(ang);
  const nx2 = nx * nx, nxy2 = 2 * nx * ny, ny2 = ny * ny;
  for (let s = 0; s < n; s++) {
    for (let y = 0; y < H; y++) {
      const yn = ((y + 1) % H) * W, ys = ((y - 1 + H) % H) * W, yc = y * W;
      for (let x = 0; x < W; x++) {
        const xe = (x + 1) % W, xw = (x - 1 + W) % W, i = yc + x;
        const a = A[i], b = B[i];
        const ae = A[yc + xe], aw = A[yc + xw], an0 = A[yn + x], as0 = A[ys + x];
        const ane = A[yn + xe], anw = A[yn + xw], ase = A[ys + xe], asw = A[ys + xw];
        const be = B[yc + xe], bw = B[yc + xw], bn0 = B[yn + x], bs0 = B[ys + x];
        const bne = B[yn + xe], bnw = B[yn + xw], bse = B[ys + xe], bsw = B[ys + xw];
        let la = 0.2 * (ae + aw + an0 + as0) + 0.05 * (ane + anw + ase + asw) - a;
        let lb = 0.2 * (be + bw + bn0 + bs0) + 0.05 * (bne + bnw + bse + bsw) - b;
        if (an > 0) {
          const axx = ae + aw - 2 * a, ayy = an0 + as0 - 2 * a, axy = 0.25 * (ane - anw - ase + asw);
          const bxx = be + bw - 2 * b, byy = bn0 + bs0 - 2 * b, bxy = 0.25 * (bne - bnw - bse + bsw);
          la -= an * 0.25 * (nx2 * axx + nxy2 * axy + ny2 * ayy);
          lb -= an * 0.25 * (nx2 * bxx + nxy2 * bxy + ny2 * byy);
        }
        const abb = a * b * b;
        A2[i] = clamp(a + la - abb + F * (1 - a), 0, 1);
        B2[i] = clamp(b + 0.5 * lb + abb - (F + k) * b, 0, 1);
      }
    }
    [A, A2] = [A2, A]; [B, B2] = [B2, B];
  }
  f.A = A; f.B = B; f.step += n;
  return f;
}

export function census(f) {
  const { W, H, B } = f, seen = new Uint8Array(W * H), stack = [];
  let bodies = 0, on = 0, sum = 0, sq = 0;
  for (let i = 0; i < W * H; i++) {
    const b = B[i]; sum += b; sq += b * b;
    if (b <= 0.2) continue;
    on++;
    if (seen[i]) continue;
    bodies++; seen[i] = 1; stack.push(i);
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j - x) / W;
      for (const nb of [y * W + (x + 1) % W, y * W + (x - 1 + W) % W, ((y + 1) % H) * W + x, ((y - 1 + H) % H) * W + x]) {
        if (!seen[nb] && B[nb] > 0.2) { seen[nb] = 1; stack.push(nb); }
      }
    }
  }
  const n = W * H, mean = sum / n, std = Math.sqrt(Math.max(0, sq / n - mean * mean));
  return { bodies, coverage: +(on / n).toFixed(3), mean: +mean.toFixed(4), std: +std.toFixed(4) };
}

export function labelCensus({ bodies, coverage }, W = 128, H = 96) {
  if (bodies === 0) return 'DEAD';
  if (coverage >= 0.6) return 'FILLED';
  const area = coverage * W * H / bodies;
  const thresh = 150 * (W * H) / (128 * 96);
  if (area < thresh) return bodies >= 10 ? 'SPOTS' : 'SPARSE';
  return 'MAZE';
}

export function analyze(f) {
  const { W, H, B } = f;
  const c = census(f);
  const variance = c.std * c.std;
  // gradient structure tensor for anisotropy coherence and dominant stripe orientation
  let jxx = 0, jyy = 0, jxy = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = B[y * W + (x + 1) % W] - B[y * W + (x - 1 + W) % W];
    const gy = B[((y + 1) % H) * W + x] - B[((y - 1 + H) % H) * W + x];
    jxx += gx * gx; jyy += gy * gy; jxy += gx * gy;
  }
  const tr = jxx + jyy, diff = jxx - jyy;
  const coherence = tr > 1e-8 ? Math.hypot(diff, 2 * jxy) / tr : 0;
  const orientation_deg = +(0.5 * Math.atan2(2 * jxy, diff) * 180 / Math.PI).toFixed(1);
  // radial autocorrelation peak (dominant Turing wavelength in cells)
  let wavelength_cells = null, bestCorr = 0.05;
  if (variance > 1e-5) {
    let dipped = false;
    const maxLag = Math.min(28, Math.floor(Math.min(W, H) / 3));
    for (let lag = 2; lag <= maxLag; lag++) {
      let acc = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v0 = B[y * W + x] - c.mean;
        acc += v0 * ((B[y * W + (x + lag) % W] - c.mean) + (B[((y + lag) % H) * W + x] - c.mean)) * 0.5;
      }
      const corr = acc / (W * H * variance);
      if (corr < 0) dipped = true;
      if (dipped && corr > bestCorr) { bestCorr = corr; wavelength_cells = lag; }
    }
  }
  return Object.assign({}, c, {
    label: labelCensus(c, W, H),
    coherence: +coherence.toFixed(3),
    orientation_deg,
    wavelength_cells,
  });
}

export function toText(f, cols = 64, rows = 24) {
  const { W, H, B } = f, cw = W / cols, ch = H / rows, out = [];
  for (let r = 0; r < rows; r++) {
    let s = '';
    for (let c = 0; c < cols; c++) {
      let sum = 0, n = 0;
      for (let y = Math.floor(r * ch); y < Math.floor((r + 1) * ch); y++) {
        for (let x = Math.floor(c * cw); x < Math.floor((c + 1) * cw); x++) { sum += B[y * W + x]; n++; }
      }
      s += RAMP[Math.min(8, Math.round((n ? sum / n : 0) / 0.4 * 8))];
    }
    out.push(s.replace(/\s+$/, ''));
  }
  return out.join('\n');
}

export function passageText(f, segments = 6, rot = 0, cols = 64, rows = 28) {
  const { W, H, B } = f, seg = 2 * Math.PI / segments, ramp = ' .:-=+*#%@', out = [];
  const at = (u, v) => {
    const cx = Math.floor((u - Math.floor(u)) * W), cy = Math.floor((v - Math.floor(v)) * H);
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += B[((cy + dy + H) % H) * W + (cx + dx + W) % W];
    return s / 9;
  };
  for (let y = 0; y < rows; y++) {
    let s = '';
    for (let x = 0; x < cols; x++) {
      const px = ((x + 0.5) / cols - 0.5) * cols / (rows * 2), py = 0.5 - (y + 0.5) / rows, r = Math.hypot(px, py);
      let a = ((Math.atan2(py, px) + rot) % seg + seg) % seg; a = Math.abs(a - 0.5 * seg);
      const depth = 0.22 / Math.max(r, 0.015);
      const b = at(a / (0.5 * seg) * 0.5 + 0.03 * depth, depth);
      const fog = clamp((r - 0.02) / 0.28, 0, 1);
      s += ramp[Math.min(9, Math.round((fog * Math.min(1, b / 0.4) + (1 - fog) * 0.95) * 9))];
    }
    out.push(s.replace(/\s+$/, ''));
  }
  return out.join('\n');
}

export function grow({ F, k, stamp = null, seed = 1, moments = [300, 2000, 7000], W = 128, H = 96, segments, aniso = 0, angle = 0, allowExtended = false }) {
  const lim = allowExtended ? EXTENDED_BOX : BOX;
  F = clamp(+F, lim.F0, lim.F1); k = clamp(+k, lim.k0, lim.k1);
  const rand = rng(seed), f = seedField(W, H, rand, stamp);
  const frames = [];
  for (const m of [...moments].sort((a, b) => a - b)) {
    stepField(f, F, k, Math.max(0, m - f.step), { aniso, angle });
    const c = census(f);
    frames.push({ step: f.step, bodies: c.bodies, coverage: c.coverage, mean: c.mean, std: c.std, label: labelCensus(c, W, H), text: toText(f) });
  }
  const metrics = analyze(f);
  const seg = segments || [5, 6, 8][Math.floor(rand() * 3)], rot = rand() * Math.PI * 2;
  return { F, k, place: nearestPlace(F, k), features: saddleFeature(F, k), frames, metrics, passage: { segments: seg, text: passageText(f, seg, rot) } };
}

// Carry live state along a sequence of (F, k) waypoints: built for q-hysteresis and q-alive.
export function hysteresis({ points, stepsPerPoint = 1600, seed = 1, W = 96, H = 72, includeText = false }) {
  const rand = rng(seed), f = seedField(W, H, rand, null);
  const trace = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const F = clamp(+p.F, EXTENDED_BOX.F0, EXTENDED_BOX.F1);
    const k = clamp(+p.k, EXTENDED_BOX.k0, EXTENDED_BOX.k1);
    const st = clamp(Math.round(+p.steps || stepsPerPoint), 100, 6000);
    stepField(f, F, k, st);
    const m = analyze(f);
    const row = { index: i, F, k, steps: st, total_steps: f.step, place: nearestPlace(F, k), ...m };
    if (includeText) row.text = toText(f, 48, 18);
    trace.push(row);
  }
  return { W, H, seed, waypoints: trace, survived: trace.every(t => t.bodies > 0) };
}

// Mini 2D parameter sweep (supports F up to 0.25 and k down to 0.01 to probe q-edge past 0.09).
export function sweep({ F0 = 0.075, F1 = 0.125, k0 = 0.056, k1 = 0.066, cols = 5, rows = 4, steps = 1800, seed = 7, W = 48, H = 48 }) {
  F0 = clamp(+F0, EXTENDED_BOX.F0, EXTENDED_BOX.F1);
  F1 = clamp(+F1, EXTENDED_BOX.F0, EXTENDED_BOX.F1);
  k0 = clamp(+k0, EXTENDED_BOX.k0, EXTENDED_BOX.k1);
  k1 = clamp(+k1, EXTENDED_BOX.k0, EXTENDED_BOX.k1);
  cols = clamp(Math.round(cols), 2, 7);
  rows = clamp(Math.round(rows), 2, 6);
  steps = clamp(Math.round(steps), 200, 4000);
  const cells = [];
  const sym = { DEAD: '.', SPARSE: 'o', SPOTS: '*', MAZE: '#', FILLED: '@' };
  const mapLines = [];
  for (let r = rows - 1; r >= 0; r--) {
    const k = +(k0 + (k1 - k0) * (r + 0.5) / rows).toFixed(5);
    let line = `k=${k.toFixed(4)} | `;
    for (let c = 0; c < cols; c++) {
      const F = +(F0 + (F1 - F0) * (c + 0.5) / cols).toFixed(5);
      const f = seedField(W, H, rng(seed + r * 31 + c * 7), null);
      stepField(f, F, k, steps);
      const m = census(f);
      const label = labelCensus(m, W, H);
      cells.push({ F, k, label, bodies: m.bodies, coverage: m.coverage, mean: m.mean, std: m.std });
      line += sym[label] + ' ';
    }
    mapLines.push(line.trimEnd());
  }
  mapLines.push('legend: . DEAD  o SPARSE  * SPOTS  # MAZE  @ FILLED');
  return { box: { F0, F1, k0, k1 }, cols, rows, steps, W, H, map: mapLines.join('\n'), cells };
}

// Controlled isotropic vs anisotropic comparison from identical seed: built for q-aniso.
export function anisoCompare({ F, k, aniso = 0.45, angleDeg = 35, steps = 3000, seed = 1, W = 96, H = 72 }) {
  F = clamp(+F, BOX.F0, BOX.F1); k = clamp(+k, BOX.k0, BOX.k1);
  aniso = clamp(+aniso, 0.05, 0.6);
  steps = clamp(Math.round(steps), 400, 6000);
  const rad = (+angleDeg || 0) * Math.PI / 180;
  const fIso = seedField(W, H, rng(seed), null);
  const fAni = seedField(W, H, rng(seed), null);
  stepField(fIso, F, k, steps, { aniso: 0 });
  stepField(fAni, F, k, steps, { aniso, angle: rad });
  const mIso = analyze(fIso), mAni = analyze(fAni);
  return {
    F, k, place: nearestPlace(F, k), aniso, angle_deg: +angleDeg, steps,
    isotropic: { ...mIso, text: toText(fIso, 48, 18) },
    anisotropic: { ...mAni, text: toText(fAni, 48, 18) },
    coherence_shift: +(mAni.coherence - mIso.coherence).toFixed(3),
  };
}

export function describe(frames) {
  const a = frames[0], z = frames[frames.length - 1];
  if (z.bodies === 0) return 'Nothing survived. This part of the parameter space is dead, and the field went dark.';
  if (z.coverage > 0.85) return `It filled almost everything: ${Math.round(z.coverage * 100)}% of the field is B, with ${z.bodies === 1 ? 'no gaps worth counting' : z.bodies + ' separate regions'}.`;
  const grew = z.bodies > a.bodies ? `from ${a.bodies} bod${a.bodies === 1 ? 'y' : 'ies'} to ${z.bodies}` : z.bodies < a.bodies ? `from ${a.bodies} bodies down to ${z.bodies}` : `${z.bodies} bodies, as many as it started with`;
  return `It went ${grew}, covering ${Math.round(z.coverage * 100)}% of the field.`;
}

// Deterministic band-only q-predict challenge generator (matches the Nov 21 sealed protocol).
export const TRAIN_PLACE_LABELS = {
  spots: 'SPOTS', mitosis: 'SPOTS', labyrinth: 'MAZE', worms: 'MAZE',
  spirals: 'MAZE', gliders: 'FILLED', holes: 'FILLED', flat: 'FILLED', dead: 'DEAD',
};

export function bandRulePredict(F, k) {
  const delta = k - (Math.sqrt(F) / 2 - F);
  const disc = 1 - 4 * (F + k) * (F + k) / F;
  const bUp = disc < 0 ? null : (1 + Math.sqrt(disc)) / (2 * (F + k) / F);
  const dDead = F <= 0.04 ? 0.009 : F >= 0.0525 ? 0.005 : 0.009 - 0.004 * (F - 0.04) / 0.0125;
  if (delta <= -0.001) return bUp !== null && bUp < 0.2 ? 'MAZE' : 'FILLED';
  if (delta <= 0.0032) return 'MAZE';
  if (delta > dDead) return 'DEAD';
  if (delta > 0.75 * dDead) return 'SPARSE';
  return 'SPOTS';
}

export function generateChallengePoints(seedStr, count = 12) {
  const rand = rng(hashString(String(seedStr)));
  const pts = [];
  let guard = 0;
  while (pts.length < count && guard++ < 5000) {
    const F = +(0.012 + rand() * 0.068).toFixed(4);
    const k = +(0.046 + rand() * 0.023).toFixed(4);
    const delta = k - (Math.sqrt(F) / 2 - F);
    if (delta < -0.004 || delta > 0.012) continue;
    const nn = nearestPlaceAny(F, k);
    if (nn.dist < 0.055) continue;
    if (pts.some(p => Math.hypot((p.F - F) / (BOX.F1 - BOX.F0), (p.k - k) / (BOX.k1 - BOX.k0)) < 0.04)) continue;
    pts.push({ id: pts.length + 1, F, k, nearest: nn.place, delta: +delta.toFixed(4) });
  }
  return pts;
}

export function scoreChallenge(points, predictions, { W = 96, H = 72, steps = 4500 } = {}) {
  const valid = new Set(['DEAD', 'FILLED', 'SPOTS', 'SPARSE', 'MAZE']);
  let hits = 0, nnHits = 0, ruleHits = 0;
  const details = [];
  for (const p of points) {
    const pred = String(predictions[String(p.id)] || predictions[p.id] || '').toUpperCase().trim();
    const f = seedField(W, H, rng(1), null);
    stepField(f, p.F, p.k, steps);
    const c = census(f);
    const truth = labelCensus(c, W, H);
    const nnPred = TRAIN_PLACE_LABELS[p.nearest];
    const rulePred = bandRulePredict(p.F, p.k);
    const ok = valid.has(pred) && pred === truth;
    if (ok) hits++;
    if (nnPred === truth) nnHits++;
    if (rulePred === truth) ruleHits++;
    details.push({ id: p.id, F: p.F, k: p.k, truth, predicted: pred || 'INVALID', hit: ok, nearest_place_baseline: nnPred, band_rule_baseline: rulePred, bodies: c.bodies, coverage: c.coverage });
  }
  return { total: points.length, hits, accuracy: +(hits / points.length).toFixed(3), nearest_place_hits: nnHits, band_rule_hits: ruleHits, details };
}
