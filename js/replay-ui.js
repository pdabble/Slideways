// What you see over a replay: television graphics, and a control bar that fades while it plays.
import { SPEEDS } from './replay.js';
import { CAMS } from './director.js';
import { fmt } from './game.js';
import { inUnit, UNIT } from './gearing.js';
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) if (k === 'on') e.addEventListener('click', attrs.on); else if (k === 'cls') e.className = attrs[k]; else if (k === 'style') e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); e.append(...kids.flat().filter((x) => x != null)); return e; };
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const PLAY = 'M7 4L20 12L7 20Z', PAUSE = 'M6 4H10V20H6ZM14 4H18V20H14Z', BACK = 'M12 5V19L3 12ZM21 5V19L12 12Z', FWD = 'M3 5L12 12L3 19ZM12 5L21 12L12 19Z', PREV = 'M15 5L8 12L15 19Z', NEXT = 'M9 5L16 12L9 19Z';
const luma = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 140 ? '#14161a' : '#fff'; };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class ReplayUI {
  constructor(app) {
    this.app = app; const btn = (label, d, fn, id) => el('button', { 'aria-label': label, title: label, ...(id ? { id } : {}), on: fn }, svg(d)), R = () => app.rp;
    this.time = el('input', { type: 'range', id: 'rp-time', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Position in the replay' }); this.time.addEventListener('input', () => { const T = R().tape; app.replaySeek(T.start + this.time.value / 1000 * T.length); }); this.time.addEventListener('change', () => this.time.blur());
    this.now = el('span', { cls: 'num' }); this.marks = el('div', { id: 'rp-marks' }); this.play = btn('Pause', PAUSE, () => app.replayPlay(), 'rp-play');
    this.speeds = el('div', { cls: 'seg', role: 'group', 'aria-label': 'Speed' }, SPEEDS.map((v) => el('button', { 'data-v': String(v), on: () => app.replaySpeed(v) }, `${v}×`)));
    this.car = el('b'); this.view = el('b'); this.carBox = el('div', { cls: 'pick' }, btn('Previous car', PREV, () => app.replayCar(-1)), this.car, btn('Next car', NEXT, () => app.replayCar(1)));
    $('rp-bar').replaceChildren(el('div', { cls: 'line' }, this.now, el('div', { cls: 'track' }, this.time, this.marks)), el('div', { cls: 'row' }, el('div', { cls: 'keys3' }, btn('Back 5 seconds', BACK, () => app.replayJump(-5)), this.play, btn('Forward 5 seconds', FWD, () => app.replayJump(5))), this.speeds, this.carBox, el('div', { cls: 'pick' }, btn('Previous camera', PREV, () => app.replayCam(-1)), this.view, btn('Next camera', NEXT, () => app.replayCam(1))), el('button', { id: 'rp-exit', on: () => app.closeReplay() }, 'Exit')));
    $('rp-bar').addEventListener('click', (e) => { if (e.detail > 0) e.target.closest('button')?.blur(); }); // so Space goes back to play and pause
    new ResizeObserver(() => $('replay').style.setProperty('--rpb', `${$('rp-bar').offsetHeight + 4}px`)).observe($('rp-bar')); // the name plate sits on top of the bar
    for (const n of ['pointermove', 'pointerdown', 'keydown']) addEventListener(n, () => { if (app.state === 'replay') this.wake(); }, { passive: true });
  }
  wake() { this.idle = 0; $('replay').classList.remove('idle'); }
  open(rp, trackName) {
    const T = rp.tape; this.wake(); $('replay').classList.remove('clean'); this.key = ''; this.tick = 1; this.carBox.hidden = rp.entries.length < 2; this.trackName = trackName; $('rp-order').hidden = rp.entries.length < 2;
    const at = (t) => `left:${((t - T.start) / Math.max(0.1, T.length) * 100).toFixed(2)}%`; this.marks.replaceChildren(...T.events.filter((e) => e[0] >= T.start && ((e[1] === 'wall' && e[2] > 4) || e[1] === 'lap' || e[1] === 'go')).map((e) => el('i', { cls: e[1] === 'wall' ? 'hit' : 'lap', style: at(e[0]), title: e[1] === 'wall' ? 'Contact with the wall' : e[1] === 'go' ? 'Start' : `Lap finished, ${fmt(e[2])}` })));
    this.sync(rp);
  }
  sync(rp) { // what the buttons say
    this.play.firstChild.firstChild.setAttribute('d', rp.playing ? PAUSE : PLAY); const l = rp.playing ? 'Pause' : 'Play'; this.play.title = l; this.play.setAttribute('aria-label', l); for (const b of this.speeds.children) b.setAttribute('aria-pressed', b.dataset.v === String(rp.speed)); this.car.textContent = rp.focus.name; this.view.textContent = CAMS.find((c) => c[0] === rp.cam)[1]; this.tick = 1;
  }
  update(rp, dt) {
    this.idle = (this.idle || 0) + dt; if (this.idle > 3.2 && rp.playing && !$('rp-bar').contains(document.activeElement)) $('replay').classList.add('idle');
    if ((this.tick = (this.tick || 0) + dt) < 0.1) return; this.tick = 0; const T = rp.tape, f = rp.focus, c = f.car; this.now.textContent = `${clock(rp.t - T.start)} / ${clock(T.length)}`; if (document.activeElement !== this.time) this.time.value = (rp.t - T.start) / Math.max(0.1, T.length) * 1000;
    $('rp-lap').textContent = rp.t < rp.go ? this.trackName : rp.track.open ? rp.track.sections.reduce((n, s) => (s.i <= c.hint ? s.name : n), this.trackName) : rp.laps === Infinity ? (f.lap ? `Lap ${f.lap}` : 'Out lap') : `Lap ${Math.min(Math.max(1, f.lap), rp.laps)} of ${rp.laps}`; $('rp-rate').textContent = rp.speed < 1 ? 'Slow motion' : rp.speed > 1 ? `${rp.speed}×` : '';
    const ink = luma(f.livery.paint.base); $('rp-plate').replaceChildren(el('span', { cls: 'chip', style: `background:${f.livery.paint.base};color:${ink}` }, String(f.livery.number)), el('div', {}, el('strong', {}, f.name), el('small', {}, f.spec.name)), el('div', { cls: 'fig' }, el('strong', { cls: 'num' }, String(Math.round(inUnit((c.pace ?? c.speed) * 3.6, this.app.set.unit)))), el('small', {}, UNIT[this.app.set.unit])), el('div', { cls: 'fig' }, el('strong', { cls: 'num' }, `${c.speed > 2 ? Math.round(Math.abs(c.beta) * 57.3) : 0}°`), el('small', {}, 'slide')));
    if (rp.entries.length > 1) { const O = rp.order, run = rp.t > rp.go + 4; $('rp-order').replaceChildren(...O.map((e, i) => { const g = i && run ? rp.gap(e, O[0]) : null; return el('li', { cls: e === f ? 'me' : '' }, el('span', { cls: 'num' }, String(i + 1)), el('i', { style: `background:${e.livery.paint.base}` }), el('b', {}, e.name), el('em', { cls: 'num' }, i === 0 && run ? 'Leader' : g == null ? '' : `+${g.toFixed(1)}`)); })); }
  }
}
