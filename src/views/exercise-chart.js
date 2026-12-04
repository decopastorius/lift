// Progress of one exercise across blocks: load (step line) and reps per set (bars) in two aligned
// charts sharing the session columns — never one chart with two scales — plus a per-block table.
import { html, useState } from '../vendor/preact-htm.js';
import { state, byId } from '../store.js';
import { exerciseSeries, blockSummary, codeName } from '../fatigue.js';
import { fmtNiceDate } from '../util.js';

const MAX_POINTS = 32; // keeps markers >= 8px apart on a phone
const CODE = { P: '▲', F: '●', G: '◆', R: '▼', S: '·', D: 'D' };
const TONE = { P: 'good', F: 'muted', G: 'warning', R: 'critical', S: 'muted', D: 'muted' };
const fmt = (x) => (x == null ? '–' : Number.isInteger(x) ? String(x) : x.toFixed(1));
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

export function ExerciseProgress({ exercise }) {
  const series = exerciseSeries(exercise.id, state.sessions);
  const blocks = [...new Set(series.map((p) => p.block))];
  const ranges = [['block', 'This block', 1], ['two', 'Last 2 blocks', 2], ['all', 'All', Infinity]].filter(([, , n]) => n === 1 || blocks.length >= Math.min(n, 2));
  const defaultRange = series.length <= MAX_POINTS ? 'all' : blocks.length > 1 ? 'two' : 'block';
  const [range, setRange] = useState(defaultRange);
  const [sel, setSel] = useState(null);
  if (series.length < 2) return html`<p class="muted">Progress charts appear after two sessions.</p>`;

  const keep = { block: 1, two: 2, all: Infinity }[range];
  const fromBlock = blocks.slice(-keep)[0] ?? blocks[0];
  let pts = series.filter((p) => p.block >= fromBlock);
  const trimmed = pts.length > MAX_POINTS;
  if (trimmed) pts = pts.slice(-MAX_POINTS);
  const bw = !!exercise.bodyweight;
  const showLoad = pts.some((p) => p.load > 0);
  const current = pts.find((p) => p.sessionId === sel) || pts.at(-1);

  // geometry
  const W = 340; const L = 34; const R = 8; const colW = (W - L - R) / pts.length;
  const cx = (i) => L + i * colW + colW / 2;
  const loads = pts.map((p) => p.load);
  const lo = Math.min(...loads); const hi = Math.max(...loads);
  const pad = Math.max(5, (hi - lo) * 0.15);
  const yMin = Math.max(0, Math.floor((lo - pad) / 5) * 5); const yMax = Math.ceil((hi + pad) / 5) * 5;
  const H1 = 120; const y1 = (v) => 10 + (H1 - 20) * (1 - (v - yMin) / Math.max(1, yMax - yMin));
  const repMax = Math.max(exercise.repMax || 0, ...pts.map((p) => Math.max(...p.reps))) + 1;
  const H2 = 90; const y2 = (v) => 8 + (H2 - 16) * (1 - v / repMax);
  const barW = Math.max(4, Math.min(14, colW - 4));
  const step = pts.map((p, i) => {
    const x0 = L + i * colW; const x1 = x0 + colW;
    return `${i ? 'L' : 'M'}${x0.toFixed(1)},${y1(p.load).toFixed(1)} L${x1.toFixed(1)},${y1(p.load).toFixed(1)}`;
  }).join(' ');
  const seps = pts.map((p, i) => (i > 0 && p.block !== pts[i - 1].block ? L + i * colW : null)).filter((x) => x != null);
  const blockStarts = pts.map((p, i) => (i === 0 || p.block !== pts[i - 1].block ? { i, b: p.block } : null)).filter(Boolean);
  const hit = (H) => pts.map((p, i) => html`<rect class="hit" x=${L + i * colW} y="0" width=${colW} height=${H} onClick=${() => setSel(p.sessionId)}>
    <title>Block ${p.block} · week ${p.week}${p.deload ? ' (deload)' : ''}: ${p.load || 'BW'} × ${p.reps.join(', ')}</title></rect>`);
  const range2 = (min, max) => (exercise.repMin && exercise.repMax ? html`<rect class="rep-band" x=${L} width=${W - L - R} y=${y2(max)} height=${y2(min) - y2(max)} />` : null);

  return html`<div class="ex-progress">
    ${ranges.length > 1 && html`<div class="chips">${ranges.map(([k, label]) => html`<button class=${'chip' + (range === k ? ' on' : '')} onClick=${() => { setRange(k); setSel(null); }}>${label}</button>`)}</div>`}
    <div class="viz">
      ${showLoad && html`<div class="viz-title">${bw ? 'Added load (lb)' : 'Load (lb)'}</div>
      <svg viewBox=${`0 0 ${W} ${H1}`} role="img" aria-label="Load per session">
        ${[yMin, (yMin + yMax) / 2, yMax].map((v) => html`<line class="grid" x1=${L} x2=${W - R} y1=${y1(v)} y2=${y1(v)} /><text class="axis" x=${L - 4} y=${y1(v) + 3} text-anchor="end">${fmt(v)}</text>`)}
        ${seps.map((x) => html`<line class="block-sep" x1=${x} x2=${x} y1="2" y2=${H1} />`)}
        ${blockStarts.map(({ i, b }) => html`<text class="axis block-lbl" x=${L + i * colW + 2} y="8">Block ${b}</text>`)}
        <path class="line" d=${step} />
        ${pts.map((p, i) => html`<circle class=${'dot' + (p.deload ? ' hollow' : '') + (p === current ? ' sel' : '')} cx=${cx(i)} cy=${y1(p.load)} r=${p === current ? 5 : 4} />`)}
        ${hit(H1)}
      </svg>`}
      <div class="viz-title">Reps per set at that load${exercise.repMin ? ` (target ${exercise.repMin}–${exercise.repMax} shaded)` : ''}</div>
      <svg viewBox=${`0 0 ${W} ${H2 + 30}`} role="img" aria-label="Average reps per set">
        ${range2(exercise.repMin, exercise.repMax)}
        ${[0, Math.round(repMax / 2), repMax].map((v) => html`<line class="grid" x1=${L} x2=${W - R} y1=${y2(v)} y2=${y2(v)} /><text class="axis" x=${L - 4} y=${y2(v) + 3} text-anchor="end">${v}</text>`)}
        ${seps.map((x) => html`<line class="block-sep" x1=${x} x2=${x} y1="2" y2=${H2 + 26} />`)}
        ${!showLoad && blockStarts.map(({ i, b }) => html`<text class="axis block-lbl" x=${L + i * colW + 2} y="8">Block ${b}</text>`)}
        ${pts.map((p, i) => {
          const h = Math.max(0, y2(0) - y2(p.meanReps));
          const bx = cx(i) - barW / 2;
          return html`<path class=${'bar' + (p.deload ? ' deload' : '') + (p === current ? ' sel' : '')}
            d=${`M${bx},${y2(0)} v${-Math.max(0, h - 3)} q0,-3 3,-3 h${barW - 6} q3,0 3,3 v${Math.max(0, h - 3)} z`} />`;
        })}
        ${pts.map((p, i) => html`<text class=${'code-mark tone-' + TONE[p.code]} x=${cx(i)} y=${H2 + 12} text-anchor="middle">${CODE[p.code]}</text>`)}
        ${pts.map((p, i) => (colW >= 14 || p === current ? html`<text class=${'axis' + (p === current ? ' strong' : '')} x=${cx(i)} y=${H2 + 25} text-anchor="middle">${p.week}</text>` : null))}
        ${hit(H2 + 30)}
      </svg>
      <svg width="0" height="0" aria-hidden="true"><defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" class="hatch-bg" /><line x1="0" y1="0" x2="0" y2="5" class="hatch-line" /></pattern></defs></svg>
      <p class="muted small legend">${trimmed ? `Last ${MAX_POINTS} sessions. ` : ''}Week numbers along the bottom. Hollow point, hatched bar and D = deload (not counted).
        ▲ progress · ● flat · ◆ grind · ▼ regress. Tap a session.</p>
      ${current && html`<div class="readout">
        <strong>Block ${current.block} · week ${current.week}${current.deload ? ' · deload' : ''}</strong>
        <span>${fmtNiceDate(current.date)}${current.location ? ' · ' + (byId(state.locations)[current.location]?.name || '') : ''}</span>
        <span>${current.load || (bw ? 'BW' : 0)} × ${current.reps.join(', ')}${current.rirs?.some((r) => r != null) ? ` · RIR ${current.rirs.map((r) => r ?? '–').join(', ')}` : ''}</span>
        <span>${codeName[current.code] || 'deload'}${current.rest ? ` · rest ${clock(current.rest.taken)} of ${clock(current.rest.planned)}${current.rest.measured ? '' : ' (est.)'}` : ''}</span>
      </div>`}
    </div>

    <table class="block-table">
      <thead><tr><th>Block</th><th>First</th><th>Last</th><th>Load Δ</th><th>Best e1RM</th></tr></thead>
      <tbody>${blockSummary(series).map((b) => html`<tr>
        <td>${b.block}</td>
        <td>${b.first ? `${b.first.load || (bw ? 'BW' : 0)} × ${b.first.reps.join(', ')}` : '–'}</td>
        <td>${b.last ? `${b.last.load || (bw ? 'BW' : 0)} × ${b.last.reps.join(', ')}` : '–'}</td>
        <td>${b.loadChange == null ? '–' : (b.loadChange > 0 ? '+' : '') + fmt(b.loadChange)}</td>
        <td>${b.best ? fmt(b.best) : '–'}${b.bestChange != null ? html` <small class=${b.bestChange >= 0 ? 'tone-good' : 'tone-critical'}>${b.bestChange >= 0 ? '▲' : '▼'} ${Math.abs(b.bestChange)}%</small>` : ''}</td>
      </tr>`)}</tbody>
    </table>
    <p class="muted small">Best e1RM: the best estimated one-rep max (Epley) of any set in the block, deloads excluded — a fair way to
      compare blocks, even though within a block every earned load jump makes it dip.</p>
  </div>`;
}
