import { h, esc, bar, ask, notice } from './dom.js';
import { Panels } from './panels.js';
import { RES, BUILDINGS, lvStats } from '../data/buildings.js';
import { PROFESSIONS, SKILLS } from '../data/people.js';
import { fullName, activityOf } from '../sim/survivors.js';
import { JOB_CATS, SHIFTS, canTeach, startTraining } from '../sim/jobs.js';
import { acceptVisitor, refuseVisitor, KIND_LABEL } from '../sim/visitors.js';
import { equipGuard, defenseRating, expandTerritory, expansionInfo } from '../sim/enemies.js';
import { PLACE_TYPES, SETTLE_KINDS, placeDanger, travelHours } from '../sim/worldmap.js';
import { MISSIONS, MEMBER_CAP, WEIGHT, eligible, riskLabel, startExpedition, recallExpedition, validateExpedition, activeExpeditions } from '../sim/expeditions.js';
import { priceOf, executeTrade, describeTrade, sendAid, proposeAlliance, declareWar, makePeace, recruit, canTrade, TRADE_GOODS } from '../sim/trade.js';
import { FACTIONS, STYLES, setStyle, setPolicy } from '../sim/politics.js';
import { resolveDecision } from '../sim/events.js';
import { SEASONS } from '../sim/clock.js';
import { staffOf } from '../sim/production.js';
import { capacityOf, patientsOf } from '../sim/medical.js';
import { ANIMALS, PEN_MAX } from '../data/animals.js';
import { buyAnimal, slaughter } from '../sim/livestock.js';

const P = Panels.prototype;
const ic = (k) => RES[k].icon;
const stars = (n) => '💀'.repeat(Math.max(1, Math.round(n))) + '<span class="dim">' + '·'.repeat(Math.max(0, 5 - Math.round(n))) + '</span>';
const PRESETS = [['costruzione', '🔨 Costruttore'], ['agricoltura', '🌾 Contadino'], ['produzione', '⛏️ Produzione'], ['cura', '🩺 Medico'], ['guardia', '🛡️ Guardia']];
export function stepper(value, min, max, on, step = 1) {
  const out = h('b', { class: 'stv' }, String(value)); let v = value;
  const set = (n) => { v = Math.max(min, Math.min(max, n)); out.textContent = String(v); on(v); };
  return h('span', { class: 'stepper' }, h('button', { onclick: () => set(v - step) }, '−'), out, h('button', { onclick: () => set(v + step) }, '+'));
}
const tile = (icon, label, sub, fn, badge) => h('button', { class: 'tile', onclick: fn }, h('span', { class: 'ti' }, icon, badge ? h('i', { class: 'badge urgent' }, String(badge)) : null), h('b', {}, label), h('small', {}, sub));

// ================= HUB =================
P.hub = function () {
  const g = this.g, A = this.app; const cons = g.consumption(), prod = g.production();
  const dF = g.stock.get('food') / Math.max(0.1, cons.food - prod.food);
  const body = h('div', { class: 'tiles' },
    tile('🏘️', 'Comunità', `${g.survivors.length} abitanti`, () => this.community()),
    tile('📋', 'Lavoro', 'Priorità e turni', () => this.work()),
    tile('🛡️', 'Difesa', g.alarm ? `${g.alarm} nemici vicini!` : `Valore ${defenseRating(g)}`, () => this.defense(), g.alarm || 0),
    tile('🪙', 'Commercio', `${g.places.filter((p) => p.settlement && p.settlement.contact).length} contatti`, () => this.trade()),
    tile('🏛️', 'Governo', g.gov.style, () => this.gov()),
    tile('📦', 'Risorse', dF < 2 ? 'Cibo in esaurimento!' : 'Scorte e produzione', () => this.resources(), dF < 2 ? '!' : 0),
    tile('🚪', 'Cancello', g.visitors.length ? `${g.visitors.length} in attesa` : 'Nessuno', () => this.gate(), g.visitors.length),
    tile('📜', 'Diario', 'Eventi recenti', () => this.log()));
  this.open('Gestione', body); this.cur = 'hub';
};

// ================= CANCELLO =================
P.gate = function () {
  const render = () => {
    const g = this.g, w = h('div', { class: 'plist' });
    if (!g.visitors.length) w.append(h('div', { class: 'dim' }, 'Nessuno bussa al cancello. I superstiti arrivano durante il giorno; con il tempo (e un buon governo) ne arrivano di più.'));
    const guard = g.survivors.some((s) => s.role === 'guardia');
    for (const v of g.visitors) {
      const p = v.person, left = Math.max(0, Math.ceil((v.expire - g.clock.t) / 17.5));
      const sk = Object.entries(p.skills).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, x]) => `${SKILLS[k]} ${x.toFixed(0)}`).join(' · ');
      const cond = [];
      if (p.wound > 5) cond.push('🩸 ferito'); if (p.sick) cond.push('🤢 malato'); if (p.hunger > 60) cond.push('🍽 affamato'); if (p.armed) cond.push('🔫 armato');
      const card = h('div', { class: 'vcard' },
        h('div', { class: 'ct', html: `<span class="dot" style="background:${PROFESSIONS[p.profession].color}"></span><div><b>${esc(fullName(p))}</b><small>${v.kind === 'mercante' ? 'Mercante itinerante' : PROFESSIONS[p.profession].name + ' · ' + p.age + ' anni'} · se ne va tra ~${left} h</small></div>` }),
        v.kind === 'mercante' ? h('div', { class: 'kv' }, v.hint) : h('div', {},
          h('div', { class: 'kv', html: `Carattere: ${p.traits.map((t) => ({ laborioso: 'laborioso', pigro: 'pigro', robusto: 'robusto', fragile: 'fragile', ottimista: 'ottimista', pessimista: 'pessimista', coraggioso: 'coraggioso', pauroso: 'pauroso', socievole: 'socievole', solitario: 'solitario' }[t])).join(', ')}<br>Competenze: ${sk}` }),
          h('div', { class: 'kv' }, cond.join('  ') || 'Sembra in buona salute.'), v.hint ? h('div', { class: 'kv warnt' }, `“${v.hint}”`) : h('div', { class: 'kv dim' }, guard ? 'Le tue guardie non notano nulla di strano.' : 'Senza guardie è difficile capire di chi fidarsi.')));
      const acts = h('div', { class: 'cbtns' });
      if (v.kind === 'mercante') acts.append(h('button', { class: 'cbtn pri', onclick: () => this.merchant(v.id) }, '🪙 Commercia'));
      else acts.append(h('button', { class: 'cbtn pri', onclick: () => this.accept(v.id) }, '🚪 Apri il cancello'));
      acts.append(h('button', { class: 'cbtn', onclick: () => { v.kind === 'mercante' ? (g.visitors = g.visitors.filter((q) => q !== v)) : refuseVisitor(g, v.id); this.gate(); } }, v.kind === 'mercante' ? 'Congeda' : 'Rifiuta'));
      card.append(acts); w.append(card);
    }
    const need = g.consumption();
    w.append(h('div', { class: 'dim small', html: `Ogni nuovo arrivato consuma ~${(need.food / Math.max(1, g.survivors.length)).toFixed(1)} pasti e ~${(need.water / Math.max(1, g.survivors.length)).toFixed(1)} acqua al giorno e ha bisogno di un letto (${g.bedCount()} letti per ${g.survivors.length} abitanti).` }));
    return w;
  };
  const box = h('div', {}, render());
  this.open('Al cancello', box, { live: () => { if (this.cur === 'gate') box.replaceChildren(render()); } }); this.cur = 'gate';
};
P.accept = function (id) {
  const g = this.g; const v = g.visitors.find((q) => q.id === id); if (!v) return;
  const p = acceptVisitor(g, id);
  if (!p) { this.app.hud.toast('Era un malvivente! Prepara la difesa!', 'warn'); this.gate(); return; }
  this.jobPreset(p.id);
};
P.jobPreset = function (sid) {
  const g = this.g, s = g.survivorById(sid); if (!s) return this.gate();
  const body = h('div', {}, h('p', {}, `${fullName(s)} (${PROFESSIONS[s.profession].name}) è nel rifugio. Che lavoro gli assegni?`),
    h('div', { class: 'cbtns' }, ...PRESETS.map(([k, label]) => h('button', { class: 'cbtn', onclick: async () => { const m = await import('../sim/jobs.js'); if (k === 'guardia') equipGuard(g, s, true); else { m.applyPreset(g, s, k); } s.newcomer = false; g.bus.emit('log', { text: `${s.first}: lavoro assegnato.`, kind: 'ok' }); this.gate(); } }, label))),
    h('button', { class: 'cbtn', onclick: () => this.gate() }, 'Più tardi'));
  this.open('Nuovo arrivato', body); this.cur = 'preset';
};

// ================= LAVORO =================
P.work = function () {
  const render = () => {
    const g = this.g, wrap = h('div', {});
    wrap.append(h('div', { class: 'dim small' }, 'Tocca una priorità per cambiarla: — spento, 1 bassa, 2 media, 3 alta. I lavoratori scelgono prima ciò che hanno in priorità alta. Il turno decide quando lavorano.'));
    const head = h('div', { class: 'jrow jhead' }, h('span', { class: 'jn' }, ''), ...Object.values(JOB_CATS).map((c) => h('span', { title: c.name }, c.icon)), h('span', {}, '⏱'), h('span', {}, '🛡'));
    wrap.append(head);
    for (const s of g.survivors) {
      const row = h('div', { class: 'jrow' }, h('button', { class: 'jn', onclick: () => this.person(s.id) }, h('b', {}, s.first), h('small', {}, PROFESSIONS[s.profession].name)));
      for (const k in JOB_CATS) { const v = s.prio[k]; row.append(h('button', { class: 'pv p' + v, disabled: s.role === 'guardia', onclick: () => { s.prio[k] = (v + 1) % 4; this.work(); } }, v ? String(v) : '—')); }
      row.append(h('button', { class: 'pv sh', onclick: () => { const o = Object.keys(SHIFTS); s.shift = o[(o.indexOf(s.shift) + 1) % o.length]; this.work(); } }, SHIFTS[s.shift][0]));
      row.append(h('button', { class: 'pv' + (s.role === 'guardia' ? ' p3' : ' p0'), onclick: () => { if (s.role === 'guardia') equipGuard(g, s, false); else { equipGuard(g, s, true); if (!s.armed) this.app.hud.toast('Nessuna arma in magazzino: combatterà a mani nude.', 'warn'); } this.work(); } }, s.role === 'guardia' ? '✔' : '—'));
      wrap.append(row);
    }
    wrap.append(h('div', { class: 'dim small', html: `Turni: <b>G</b>iorno, <b>N</b>otte, <b>S</b>empre. Orario di lavoro: ${g.gov.hours} ore (cambialo nel Governo). Il 🛡 mette il superstite di guardia (usa un'arma, di notte per default).` }));
    wrap.append(h('h4', {}, 'Insegnare un mestiere'));
    const teachers = g.survivors.filter((t) => Object.values(t.skills).some((v) => v >= 5));
    wrap.append(h('div', { class: 'cbtns' }, ...(teachers.length ? teachers.map((t) => h('button', { class: 'cbtn', onclick: () => this.teach(t.id) }, `🎓 ${t.first}`)) : [h('span', { class: 'dim small' }, 'Nessun esperto (abilità ≥ 5).')])));
    const learning = g.survivors.filter((s) => s.training);
    if (learning.length) wrap.append(h('div', { class: 'dim small', html: 'In addestramento: ' + learning.map((s) => `${esc(s.first)} (${SKILLS[s.training.skill]})`).join(', ') }));
    return wrap;
  };
  const box = h('div', {}, render());
  this.open('Lavoro e turni', box, { wide: true }); this.cur = 'work';
};
P.teach = function (tid) {
  const g = this.g, t = g.survivorById(tid); if (!t) return;
  const skills = Object.entries(t.skills).filter(([, v]) => v >= 5);
  const body = h('div', {}, h('p', { class: 'dim small' }, `${fullName(t)} può addestrare un compagno: l'allievo impara 4 volte più in fretta quando lavora con quella competenza. A competenza 6 acquisisce il mestiere.`));
  for (const [k] of skills) {
    body.append(h('h4', {}, SKILLS[k]));
    const row = h('div', { class: 'cbtns' });
    for (const s of g.survivors) if (canTeach(t, s, k)) row.append(h('button', { class: 'cbtn', onclick: () => { startTraining(g, t, s, k); this.app.hud.toast(`${s.first} inizia l'addestramento`, 'ok'); this.work(); } }, `${s.first} (${(s.skills[k] || 0).toFixed(1)})`));
    if (!row.children.length) row.append(h('span', { class: 'dim small' }, 'Nessun allievo adatto.'));
    body.append(row);
  }
  this.open('Addestramento', body, { back: () => this.work() }); this.cur = 'teach';
};

// ================= DIFESA =================
P.defense = function () {
  const render = () => {
    const g = this.g, wrap = h('div', {}), info = expansionInfo(g); const guards = g.survivors.filter((s) => s.role === 'guardia');
    const towers = [...g.buildings.values()].filter((b) => b.state === 'built' && (b.def.post || b.def.turret)).length;
    wrap.append(h('div', { class: 'pdet', html: `
      <div class="cact">${g.alarm ? `⚠ ${g.alarm} nemici vicini al rifugio!` : 'Nessuna minaccia vicina.'}</div>
      <ul class="kvl"><li>Valore difensivo: <b>${defenseRating(g)}</b> (recinzioni, torri, torrette, guardie)</li><li>Guardie: <b>${guards.length}</b> · armate: <b>${guards.filter((s) => s.armed).length}</b></li><li>Postazioni: <b>${towers}</b> · Munizioni: <b>${Math.floor(g.stock.get('ammo'))}</b> · Armi in magazzino: <b>${g.stock.get('weapons')}</b></li>
      <li>Nemici eliminati: <b>${g.kills}</b> · Recinzioni integre: <b>${g.stats().fenceN}</b> (${Math.round(g.stats().fenceHealth * 100)}%)</li>${g.banditPact > g.clock.day ? `<li>🤝 Patto con i malviventi fino al giorno ${g.banditPact}</li>` : ''}</ul>` }));
    wrap.append(h('h4', {}, 'Guardie'));
    const gl = h('div', { class: 'plist' });
    for (const s of g.survivors) gl.append(h('button', { class: 'prow' + (s.role === 'guardia' ? ' sel' : ''), onclick: () => { s.role === 'guardia' ? equipGuard(g, s, false) : equipGuard(g, s, true); this.defense(); } },
      h('span', { class: 'dot', style: { background: PROFESSIONS[s.profession].color } }), h('div', { class: 'pinfo' }, h('b', {}, fullName(s)), h('small', {}, `Combattimento ${(s.skills.combattimento || 0).toFixed(1)} · ${s.armed ? '🔫 armato' : 'disarmato'} · turno ${SHIFTS[s.shift]}`)), h('b', {}, s.role === 'guardia' ? '🛡' : '')));
    wrap.append(gl);
    wrap.append(h('h4', {}, 'Espandi il territorio'));
    wrap.append(h('div', { class: 'dim small', html: `Mettere in sicurezza una nuova area costa ${Object.entries(info.cost).map(([k, v]) => `${v}${ic(k)}`).join(' ')} e richiede almeno ${info.guards} guardie (ne hai ${info.haveGuards}).` }));
    wrap.append(h('div', { class: 'cbtns' }, ...[['N', '⬆ Nord'], ['E', '➡ Est'], ['S', '⬇ Sud'], ['W', '⬅ Ovest']].map(([d, l]) => h('button', { class: 'cbtn', onclick: () => { const r = expandTerritory(g, d); this.app.hud.toast(r.ok ? 'Territorio ampliato!' : r.reason, r.ok ? 'ok' : 'warn'); this.defense(); } }, l))));
    return wrap;
  };
  const box = h('div', {}, render());
  this.open('Difesa', box, { live: () => { if (this.cur === 'defense' && !document.querySelector('.mbody .cbtn:active')) box.replaceChildren(render()); } }); this.cur = 'defense';
};

// ================= RISORSE =================
P.resources = function () {
  const render = () => {
    const g = this.g, cons = g.consumption(), prod = g.production(), pw = g.power; const wrap = h('div', {});
    const rows = Object.entries(RES).map(([k, r]) => { const v = g.stock.get(k), cap = g.stock.capOf(k); const pt = g.prodTotals[k] || 0; return `<div class="rrow"><span>${r.icon} ${r.name}</span><b>${k === 'money' ? Math.floor(v) : Math.floor(v) + ' / ' + cap}</b><small>${pt ? '+' + pt + ' prodotti' : ''}</small></div>`; }).join('');
    wrap.append(h('div', { class: 'pdet', html: `${rows}<h4>Energia</h4><ul class="kvl"><li>⚡ Produzione <b>${pw.supply.toFixed(0)}</b> · Richiesta <b>${pw.demand.toFixed(0)}</b> → rendimento macchine <b class="${pw.ratio < 1 ? 'bad' : 'ok'}">${Math.round(pw.ratio * 100)}%</b></li><li>Generatori e centrali si accendono solo se serve (carburante/legna).</li></ul>
      <h4>Consumi giornalieri stimati</h4><ul class="kvl"><li>🍲 Cibo ~${cons.food.toFixed(1)} · produzione campi ~${prod.food.toFixed(1)}</li><li>💧 Acqua ~${cons.water.toFixed(1)}</li></ul>
      <h4>Moneta</h4><ul class="kvl"><li>Tasse ultimo giorno: +${g.gov.lastIncome} · Stipendi: −${g.gov.lastWages}</li></ul>` }));
    return wrap;
  };
  const box = h('div', {}, render());
  this.open('Risorse', box, { live: () => { if (this.cur === 'res') box.replaceChildren(render()); } }); this.cur = 'res';
};

// ================= GOVERNO =================
P.gov = function () {
  const render = () => {
    const g = this.g, gov = g.gov, wrap = h('div', {});
    const seg = (label, key, opts, fmt = (x) => x) => h('div', { class: 'setrow col' }, h('span', {}, label), h('div', { class: 'seg' }, ...opts.map((o) => h('button', { class: gov[key] === o ? 'on' : '', onclick: () => { setPolicy(g, key, o); this.gov(); } }, fmt(o)))));
    wrap.append(h('div', { class: 'setrow col' }, h('span', {}, 'Stile di governo'), h('div', { class: 'seg' }, ...Object.entries(STYLES).map(([k, st]) => h('button', { class: gov.style === k ? 'on' : '', onclick: () => { const r = setStyle(g, k); this.app.hud.toast(r.ok ? 'Stile cambiato' : r.reason, r.ok ? 'ok' : 'warn'); this.gov(); } }, st.name))), h('small', { class: 'dim' }, STYLES[gov.style].desc)));
    wrap.append(seg('Tasse (per abitante/giorno)', 'tax', [0, 1, 2, 3], (x) => ['Nessuna', 'Basse', 'Medie', 'Alte'][x]));
    wrap.append(seg('Stipendi', 'wage', [0, 1, 2], (x) => ['Nessuno', 'Base', 'Alti'][x]));
    wrap.append(seg('Razionamento del cibo', 'ration', ['ridotto', 'normale', 'abbondante'], (x) => x[0].toUpperCase() + x.slice(1)));
    wrap.append(seg('Orario di lavoro', 'hours', [6, 8, 10], (x) => x + ' ore'));
    wrap.append(seg('Coprifuoco', 'curfew', [false, true], (x) => (x ? 'Attivo' : 'No')));
    wrap.append(seg('Stato di emergenza', 'emergency', [false, true], (x) => (x ? 'Dichiarato' : 'No')));
    wrap.append(h('div', { class: 'dim small' }, `Entrate ultimo giorno: +${gov.lastIncome} 🪙, stipendi −${gov.lastWages} 🪙. Emergenza: +20% difesa, lavoro +8%, ma morale e consenso calano.`));
    wrap.append(h('h4', {}, 'Fazioni'));
    for (const [k, f] of Object.entries(FACTIONS)) { const n = g.survivors.filter((s) => s.faction === k).length; const a = gov.approval[k]; wrap.append(h('div', { html: bar(`${f.icon} ${f.name} (${n})`, a, a < 35 ? 'hp' : a < 55 ? 'warn' : '') + `<div class="dim small fw">${f.wants}</div>` })); }
    wrap.append(h('div', { class: 'dim small' }, `Consenso medio ${Math.round(gov.avg || 55)}%. Sotto il 35% protestano, sotto il 20% scioperano, con un consenso medio molto basso rischi rivolte e colpi di stato.`));
    return wrap;
  };
  this.open('Governo', render(), { wide: true }); this.cur = 'gov';
};

// ================= DECISIONE =================
P.decision = function (d) {
  const g = this.g; d = d || g.decisions[0]; if (!d) return;
  const body = h('div', {}, h('p', {}, d.text), h('div', { class: 'menulist' }, ...d.options.map((o) => h('button', { class: 'mbtn', onclick: () => { resolveDecision(g, d.id, o.id); this.close(); this.app.hud.refresh(); } }, h('span', {}, o.label, o.desc ? h('small', { style: { display: 'block' } }, o.desc) : null)))));
  this.open(d.title, body); this.cur = 'decision';
};

// ================= MAPPA DEL MONDO =================
P.worldmap = function (sel) {
  const g = this.g; this.mapSel = sel ?? this.mapSel ?? null;
  const render = () => {
    const wrap = h('div', {}); const R = 44, S = 330;
    const known = g.places.filter((p) => p.discovered), maxD = Math.max(12, ...known.map((p) => p.dist)) + 8;
    const sc = S / 2 / Math.min(R, maxD) * 0.94, cx = S / 2, cy = S / 2;
    let svg = `<svg viewBox="0 0 ${S} ${S}" class="wmap" role="img" aria-label="Mappa del mondo esterno"><defs><radialGradient id="mg"><stop offset="0%" stop-color="#26332a"/><stop offset="100%" stop-color="#10171b"/></radialGradient></defs><circle cx="${cx}" cy="${cy}" r="${S / 2 - 2}" fill="url(#mg)" stroke="#2c3a40"/>`;
    for (const r of [10, 20, 30, 40]) if (r < maxD) svg += `<circle cx="${cx}" cy="${cy}" r="${r * sc}" fill="none" stroke="#33444b" stroke-dasharray="3 5"/><text x="${cx + r * sc * 0.7 + 2}" y="${cy - r * sc * 0.7}" fill="#6a7d86" font-size="9">${r} km</text>`;
    // fumo / nebbia sulle zone ignote
    for (const p of g.places) {
      const x = cx + p.x * sc, y = cy + p.y * sc; if (x < 10 || y < 10 || x > S - 10 || y > S - 10) continue;
      if (!p.discovered) { if (p.hidden) continue; svg += `<g class="pl unk" data-id="${p.id}"><circle cx="${x}" cy="${y}" r="13" fill="#0c1115" stroke="#33444b" stroke-dasharray="2 3"/><text x="${x}" y="${y + 5}" text-anchor="middle" fill="#6a7d86" font-size="14">?</text></g>`; continue; }
      const s = p.settlement, col = s ? (s.state === 'conquistato' ? '#e0584a' : s.alliance ? '#6fcf8a' : s.contact ? '#6aa8e8' : '#c8a850') : p.ruined ? '#555' : '#8a9aa3';
      svg += `<g class="pl${this.mapSel === p.id ? ' sel' : ''}" data-id="${p.id}"><circle cx="${x}" cy="${y}" r="15" fill="#121a20" stroke="${col}" stroke-width="${this.mapSel === p.id ? 3 : 1.6}"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-size="16">${s ? SETTLE_KINDS[p.skind].icon : PLACE_TYPES[p.type].icon}</text></g>`;
    }
    for (const e of activeExpeditions(g)) { const p = g.places.find((q) => q.id === e.placeId); const f = e.phase === 'out' ? e.t / e.tOut : e.phase === 'work' ? 1 : 1 - (e.t - e.tOut - e.tWork) / (e.total - e.tOut - e.tWork); svg += `<circle cx="${cx + p.x * sc * f}" cy="${cy + p.y * sc * f}" r="5" fill="#f0b84a" stroke="#000"/>`; }
    svg += `<g><circle cx="${cx}" cy="${cy}" r="14" fill="#1a2a1e" stroke="#f0b84a" stroke-width="2"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="16">🏠</text></g></svg>`;
    const mapEl = h('div', { class: 'mapbox', html: svg });
    mapEl.addEventListener('click', (ev) => { const el = ev.target.closest('.pl'); if (!el) { this.mapSel = null; this.worldmap(); return; } const id = +el.dataset.id; const p = g.places.find((q) => q.id === id); if (p && p.discovered) { this.mapSel = id; this.worldmap(); } else this.app.hud.toast('Zona inesplorata: organizza una spedizione di esplorazione per scoprirla.', 'info'); });
    wrap.append(mapEl);
    const known2 = known.length, total = g.places.length;
    wrap.append(h('div', { class: 'dim small' }, `Località scoperte: ${known2} · Giorno ${g.clock.day}, ${SEASONS[g.clock.season]}. I “?” sono zone ancora ignote: la missione 🧭 Esplorazione le rivela.`));
    const p = g.places.find((q) => q.id === this.mapSel);
    if (p) wrap.append(this.placeCard(p));
    const ex = g.expeditions.filter((e) => e.status === 'active');
    if (ex.length) { wrap.append(h('h4', {}, 'Spedizioni in corso')); for (const e of ex) wrap.append(this.expCard(e)); }
    const recent = g.expeditions.filter((e) => e.status !== 'active').slice(-2).reverse();
    if (recent.length) { wrap.append(h('h4', {}, 'Ultime spedizioni')); for (const e of recent) wrap.append(h('details', { class: 'rep' }, h('summary', {}, `${g.places.find((q) => q.id === e.placeId).name} — ${e.status === 'done' ? 'tornati' : 'persi'}`), h('ul', { class: 'kvl' }, ...e.report.map((r) => h('li', {}, r))))); }
    return wrap;
  };
  const box = h('div', {}, render());
  this.open('Mappa del mondo', box, { wide: true, live: () => { if (this.cur === 'map' && !document.querySelector('.mbody details[open]')) box.replaceChildren(render()); } }); this.cur = 'map';
};
P.expCard = function (e) {
  const g = this.g, p = g.places.find((q) => q.id === e.placeId), mem = e.members.map((id) => g.survivorById(id)).filter(Boolean);
  const pct = Math.min(100, (e.t / e.total) * 100); const ph = { out: 'In viaggio', work: 'Sul posto', back: 'Rientro' }[e.phase];
  return h('div', { class: 'vcard' }, h('div', { html: `<b>${MISSIONS[e.mission].icon} ${esc(p.name)}</b> <small>${ph} · ${mem.map((m) => esc(m.first)).join(', ')} · mancano ~${Math.max(0, ((e.total - e.t) / 17.5)).toFixed(1)} h</small>` }),
    h('div', { html: bar('Progresso', pct, 'fat') }), h('div', { class: 'dim small' }, `🍲 ${e.food.toFixed(1)} · 💧 ${e.water.toFixed(1)} · 💊 ${e.medicine} · 🎯 ${e.ammo} · ${e.report[e.report.length - 1] || ''}`),
    e.phase !== 'back' ? h('div', { class: 'cbtns' }, h('button', { class: 'cbtn', onclick: () => { recallExpedition(g, e.id); this.worldmap(); } }, '↩ Richiama')) : null);
};
P.placeCard = function (p) {
  const g = this.g, T = PLACE_TYPES[p.type], s = p.settlement, hrs = travelHours(p);
  const lootTxt = Object.keys(p.max).length ? Object.entries(p.max).map(([k, v]) => `${ic(k)}~${Math.max(1, Math.round(p.pool[k] / 5) * 5)}`).join(' ') : '—';
  const v = h('div', { class: 'vcard' });
  v.append(h('div', { class: 'ct', html: `<span class="dot big">${s ? SETTLE_KINDS[p.skind].icon : T.icon}</span><div><b>${esc(p.name)}</b><small>${s ? SETTLE_KINDS[p.skind].name : T.name}</small></div>` }));
  v.append(h('div', { class: 'kv dim' }, p.desc));
  v.append(h('ul', { class: 'kvl', html: `<li>📏 Distanza: <b>${p.dist} km</b> · ⏱ Viaggio: <b>${hrs.toFixed(1)} h</b> a tratta</li><li>Pericolo: ${stars(placeDanger(g, p))}${p.secured ? ' (parzialmente messa in sicurezza)' : ''}</li>${Object.keys(p.max).length ? `<li>Risorse recuperabili: ${lootTxt}${p.visited ? '' : ' (stima)'}</li><li>Possibili superstiti: ${Math.round(p.survChance * 100)}%</li>` : ''}${p.visited ? `<li>Visitata ${p.visited} volte</li>` : ''}` }));
  if (s) {
    if (s.state !== 'attivo') v.append(h('div', { class: 'kv bad' }, s.state === 'conquistato' ? 'Conquistata da un gruppo ostile: nessun commercio, pericolosa.' : 'Distrutta.'));
    else v.append(h('div', { class: 'kv', html: s.contact ? `Rapporti: <b>${Math.round(s.relation)}</b>${s.alliance ? ' 🤝 alleati' : ''}${s.war ? ' ⚔ guerra' : ''}<br>Produce: ${s.produces.map(ic).join(' ') || 'un po\' di tutto'} · Cerca: ${s.needs.map(ic).join(' ') || '—'}${s.crisis ? `<br><b class="bad">Crisi: ${s.crisis.type}</b>` : ''}${s.blockedUntil > g.clock.day ? '<br>🚧 strade bloccate' : ''}` : '<span class="dim">Nessun contatto: manda un emissario o un viaggio commerciale per conoscerli.</span>' }));
  }
  const acts = h('div', { class: 'cbtns' });
  if (!s || s.state === 'conquistato' || s.state === 'distrutto') acts.append(h('button', { class: 'cbtn pri', onclick: () => this.plan(p.id, 'saccheggio') }, '🎒 Recupero risorse'));
  acts.append(h('button', { class: 'cbtn', onclick: () => this.plan(p.id, 'esplora') }, '🧭 Esplorazione'));
  if (s && s.state === 'attivo') { acts.append(h('button', { class: 'cbtn pri', onclick: () => this.plan(p.id, 'commercio') }, '🪙 Commercio'), h('button', { class: 'cbtn', onclick: () => this.plan(p.id, 'emissario') }, '🤝 Emissario')); if (s.contact) acts.append(h('button', { class: 'cbtn', onclick: () => this.trade(p.id) }, '📊 Prezzi e rapporti')); }
  v.append(acts); return v;
};

// ================= PIANIFICA SPEDIZIONE =================
P.plan = function (placeId, mission) {
  const g = this.g, p = g.places.find((q) => q.id === placeId), st = g.stock; const spec = { placeId, mission, members: [], weapons: 0, food: 4, water: 6, medicine: 0, ammo: 0, cargo: {}, buy: {}, budget: 0, gift: {} };
  const body = h('div', {}); const riskEl = h('div', { class: 'riskbox' }), capEl = h('div', {}), errEl = h('div', { class: 'bad small' });
  const update = () => {
    const n = spec.members.length, r = riskLabel(g, p, spec), cap = n * MEMBER_CAP; const used = Object.entries(spec.cargo).reduce((a, [k, v]) => a + v * (WEIGHT[k] || 1), 0);
    riskEl.innerHTML = `Rischio stimato: <b class="${r.pct >= 30 ? 'bad' : r.pct >= 12 ? '' : 'ok'}">${r.label}</b> <span class="dim">(~${r.pct}% di insuccesso)</span>`;
    capEl.innerHTML = bar(`Capacità ${used}/${cap}`, cap ? (used / cap) * 100 : 0, 'fat') + `<div class="dim small">Ogni persona porta ${MEMBER_CAP} unità. Il bottino riempie lo spazio libero.</div>`;
  };
  body.append(h('div', { class: 'dim small', html: `<b>${MISSIONS[mission].icon} ${MISSIONS[mission].name}</b> verso <b>${esc(p.name)}</b> — ${p.dist} km, ${travelHours(p).toFixed(1)} h a tratta. ${MISSIONS[mission].desc}` }));
  body.append(h('h4', {}, 'Squadra'));
  const ml = h('div', { class: 'plist' });
  for (const s of g.survivors) { const ok = eligible(g, s); const row = h('button', { class: 'prow', disabled: !ok, onclick: () => { const i = spec.members.indexOf(s.id); if (i >= 0) spec.members.splice(i, 1); else spec.members.push(s.id); row.classList.toggle('sel', i < 0); spec.weapons = Math.min(spec.weapons, spec.members.length); update(); } },
    h('span', { class: 'dot', style: { background: PROFESSIONS[s.profession].color } }), h('div', { class: 'pinfo' }, h('b', {}, fullName(s)), h('small', {}, ok ? `Combattimento ${(s.skills.combattimento || 0).toFixed(0)} · Esplorazione ${(s.skills.esplorazione || 0).toFixed(0)} · salute ${Math.round(s.health)}` : 'Non in condizioni di partire'))); ml.append(row); }
  body.append(ml);
  body.append(h('h4', {}, 'Equipaggiamento e rifornimenti'));
  const lines = [['🔫 Armi', 'weapons', st.get('weapons'), () => spec.members.length], ['🍲 Cibo', 'food', st.get('food')], ['💧 Acqua', 'water', st.get('water')], ['💊 Medicine', 'medicine', st.get('medicine')], ['🎯 Munizioni', 'ammo', st.get('ammo')]];
  for (const [label, key, have, lim] of lines) body.append(h('div', { class: 'setrow' }, h('span', {}, `${label} `, h('small', {}, `(hai ${Math.floor(have)})`)), stepper(spec[key], 0, 999, (v) => { const m = Math.min(Math.floor(have), lim ? lim() : 999); spec[key] = Math.min(v, m); update(); }, key === 'food' || key === 'water' ? 2 : 1)));
  body.append(h('div', { class: 'dim small' }, 'Ogni persona consuma ~0,1 cibo e ~0,2 acqua all\'ora. Se i rifornimenti finiscono, i membri perdono salute.'));
  if (mission === 'commercio') {
    const s = p.settlement;
    body.append(h('h4', {}, 'Scambi'));
    body.append(h('div', { class: 'dim small' }, 'Quanto vendere dal tuo magazzino (carico) e cosa comprare, con il budget in monete. Lo scambio avviene all\'arrivo ai prezzi del momento.'));
    const tb = h('div', { class: 'ttable' }, h('div', { class: 'trow thead' }, h('span', {}, 'Merce'), h('span', {}, 'Vendi'), h('span', {}, 'Compra')));
    for (const k of TRADE_GOODS) { const pb = priceOf(g, p, k, 'buy'), ps = priceOf(g, p, k, 'sell'); tb.append(h('div', { class: 'trow' }, h('span', { html: `${ic(k)} ${RES[k].name}<small class="dim"> ${ps}→ / ${pb}← · hanno ${Math.floor(s.stock[k])}</small>` }),
      stepper(0, 0, Math.floor(st.get(k)), (v) => { spec.cargo[k] = v; update(); }, 5), stepper(0, 0, Math.floor(s.stock[k]), (v) => { spec.buy[k] = v; }, 5))); }
    body.append(tb);
    body.append(h('div', { class: 'setrow' }, h('span', {}, '🪙 Budget ', h('small', {}, `(hai ${Math.floor(st.get('money'))})`)), stepper(0, 0, Math.floor(st.get('money')), (v) => { spec.budget = v; }, 10)));
  }
  if (mission === 'emissario') {
    body.append(h('h4', {}, 'Doni'));
    for (const k of ['money', 'food', 'medicine', 'scrap']) body.append(h('div', { class: 'setrow' }, h('span', {}, `${ic(k)} ${RES[k].name} `, h('small', {}, `(hai ${Math.floor(st.get(k))})`)), stepper(0, 0, Math.floor(st.get(k)), (v) => { spec.gift[k] = v; }, k === 'money' ? 10 : 2)));
  }
  body.append(capEl, riskEl, errEl);
  body.append(h('button', { class: 'mbtn pri', onclick: () => { const r = startExpedition(g, spec); if (!r.ok) { errEl.textContent = r.reason; return; } this.app.hud.toast('Spedizione partita!', 'ok'); this.worldmap(p.id); } }, '🚀 Parti'));
  update();
  this.open('Organizza spedizione', body, { back: () => this.worldmap(p.id), wide: true }); this.cur = 'plan';
};

// ================= COMMERCIO =================
P.trade = function (focus) {
  const g = this.g; const render = () => {
    const wrap = h('div', {}); const sets = g.places.filter((p) => p.settlement && p.discovered);
    wrap.append(h('div', { class: 'dim small', html: `Hai <b>${Math.floor(g.stock.get('money'))} 🪙</b>. Il commercio avviene con viaggi 🪙 dalla Mappa; i mercanti possono anche venire al tuo cancello. Prezzi, scorte e bisogni cambiano ogni giorno.` }));
    if (!sets.length) wrap.append(h('div', { class: 'dim' }, 'Non hai ancora scoperto insediamenti. Esplora con una spedizione 🧭.'));
    for (const p of sets) {
      const s = p.settlement, open = focus === p.id;
      const head = h('div', { class: 'vcard' }, h('div', { class: 'ct', html: `<span class="dot big">${SETTLE_KINDS[p.skind].icon}</span><div><b>${esc(p.name)}</b><small>${SETTLE_KINDS[p.skind].name} · ${p.dist} km · ${s.state}</small></div>` }));
      if (s.state === 'attivo' || s.state === 'conquistato') {
        head.append(h('div', { html: s.contact ? bar('Rapporti', (s.relation + 100) / 2, s.relation < 0 ? 'hp' : '') + `<div class="kv">${s.alliance ? '🤝 Alleati. ' : ''}${s.war ? '⚔ In guerra. ' : ''}Produce ${s.produces.map(ic).join(' ') || '—'} · Cerca ${s.needs.map(ic).join(' ') || '—'}${s.crisis ? ` · <b class="bad">${s.crisis.type}</b>` : ''}${s.deal ? ` · 🏷 offerta su ${ic(s.deal.res)}` : ''}</div>` : '<div class="dim small">Nessun contatto stabilito.</div>' }));
        if (s.contact && s.state === 'attivo') {
          const acts = h('div', { class: 'cbtns' });
          acts.append(h('button', { class: 'cbtn pri', onclick: () => this.plan(p.id, 'commercio') }, '🪙 Viaggio commerciale'), h('button', { class: 'cbtn', onclick: () => this.plan(p.id, 'emissario') }, '🤝 Emissario'));
          acts.append(h('button', { class: 'cbtn', onclick: () => this.aid(p.id) }, '🎁 Invia aiuti'));
          if (!s.alliance && !s.war) acts.append(h('button', { class: 'cbtn', onclick: () => { const r = proposeAlliance(g, p); this.app.hud.toast(r.ok ? 'Alleanza stretta!' : r.reason, r.ok ? 'ok' : 'warn'); this.trade(focus); } }, '🤝 Alleanza (150🪙)'));
          acts.append(h('button', { class: 'cbtn', onclick: () => { const r = recruit(g, p); this.app.hud.toast(r.ok ? 'Un volontario sta arrivando' : r.reason, r.ok ? 'ok' : 'warn'); this.trade(focus); } }, '👤 Recluta (60🪙)'));
          acts.append(s.war ? h('button', { class: 'cbtn', onclick: () => { const r = makePeace(g, p); this.app.hud.toast(r.ok ? 'Pace!' : r.reason, r.ok ? 'ok' : 'warn'); this.trade(focus); } }, '🕊 Pace (100🪙)') : h('button', { class: 'cbtn', onclick: () => ask(`Dichiarare guerra a ${p.name}? Interromperà i commerci e manderanno razziatori.`, () => { declareWar(g, p); this.trade(focus); }, { yes: 'Dichiara guerra' }) }, '⚔ Guerra'));
          head.append(acts);
        }
        if (open || s.contact) head.append(h('details', { class: 'rep', open }, h('summary', {}, 'Prezzi (vendi → / compri ←)'), h('div', { class: 'pricegrid', html: TRADE_GOODS.map((k) => `<span>${ic(k)} ${priceOf(g, p, k, 'sell')}→ ${priceOf(g, p, k, 'buy')}←<small class="dim"> (${Math.floor(s.stock[k])})</small></span>`).join('') })));
      }
      wrap.append(head);
    }
    return wrap;
  };
  this.open('Commercio e diplomazia', render(), { wide: true }); this.cur = 'trade';
};
P.aid = function (pid) {
  const g = this.g, p = g.places.find((q) => q.id === pid), give = {};
  const body = h('div', {}, h('p', { class: 'dim small' }, `Invia risorse a ${p.name}: migliorano i rapporti e possono salvarlo da una crisi (carestia: 30+ cibo; epidemia: 4+ medicine).`));
  for (const k of ['food', 'medicine', 'wood', 'scrap', 'water']) body.append(h('div', { class: 'setrow' }, h('span', {}, `${ic(k)} ${RES[k].name} `, h('small', {}, `(hai ${Math.floor(g.stock.get(k))})`)), stepper(0, 0, Math.floor(g.stock.get(k)), (v) => { give[k] = v; }, 5)));
  body.append(h('button', { class: 'mbtn pri', onclick: () => { const r = sendAid(g, p, Object.fromEntries(Object.entries(give).filter(([, v]) => v > 0))); this.app.hud.toast(r.ok ? 'Aiuti inviati' : r.reason, r.ok ? 'ok' : 'warn'); this.trade(pid); } }, '🎁 Invia'));
  this.open('Invia aiuti', body, { back: () => this.trade(pid) }); this.cur = 'aid';
};
P.merchant = function (vid) {
  const g = this.g, v = g.visitors.find((q) => q.id === vid); if (!v) return this.gate(); const p = g.places.find((q) => q.id === v.trader.placeId); const sells = {}, buys = {};
  const body = h('div', {}, h('div', { class: 'dim small' }, `Mercante di ${p.name}. Commercia subito al cancello (prezzi con un piccolo ricarico). Hai ${Math.floor(g.stock.get('money'))} 🪙.`));
  const tb = h('div', { class: 'ttable' }, h('div', { class: 'trow thead' }, h('span', {}, 'Merce'), h('span', {}, 'Vendi'), h('span', {}, 'Compra')));
  for (const k of TRADE_GOODS) { const pb = priceOf(g, p, k, 'buy') * 1.1, ps = priceOf(g, p, k, 'sell') * 0.95; const maxBuy = Math.floor(p.settlement.stock[k] * 0.3); tb.append(h('div', { class: 'trow' }, h('span', { html: `${ic(k)} ${RES[k].name}<small class="dim"> ${ps.toFixed(1)}→ / ${pb.toFixed(1)}←</small>` }), stepper(0, 0, Math.floor(g.stock.get(k)), (x) => { sells[k] = x; }, 5), stepper(0, 0, maxBuy, (x) => { buys[k] = x; }, 5))); }
  body.append(tb);
  body.append(h('button', { class: 'mbtn pri', onclick: () => {
    let spent = 0, earned = 0;
    for (const k in sells) if (sells[k] > 0 && g.stock.get(k) >= sells[k]) { const gain = Math.round(priceOf(g, p, k, 'sell') * 0.95 * sells[k]); if (p.settlement.money >= gain) { g.stock.res[k] -= sells[k]; g.stock.res.money += gain; p.settlement.stock[k] += sells[k]; p.settlement.money -= gain; earned += gain; } }
    for (const k in buys) if (buys[k] > 0) { const cost = Math.round(priceOf(g, p, k, 'buy') * 1.1 * buys[k]); if (g.stock.get('money') >= cost && p.settlement.stock[k] >= buys[k]) { g.stock.res.money -= cost; g.stock.add(k, buys[k]); p.settlement.stock[k] -= buys[k]; p.settlement.money += cost; spent += cost; } }
    g.tradeVolume = (g.tradeVolume || 0) + earned + spent; p.settlement.relation = Math.min(100, p.settlement.relation + Math.min(5, (earned + spent) / 60));
    this.app.hud.toast(`Scambio: +${earned}🪙 −${spent}🪙`, 'ok'); this.gate();
  } }, '🤝 Conferma lo scambio'));
  this.open('Mercante', body, { back: () => this.gate(), wide: true }); this.cur = 'merchant';
};

// ================= PERSONALE DI UN EDIFICIO =================
P.staff = function (bid) {
  const g = this.g, b = g.buildings.get(bid); if (!b) return;
  const render = () => {
    const wrap = h('div', {}); const max = b.def.staff || 0; const cur = staffOf(g, b);
    wrap.append(h('div', { class: 'dim small' }, `Personale: ${cur.length}/${max}. Gli assegnati lavorano qui con priorità${b.type === 'infirmary' ? ' (i medici curano i pazienti ricoverati)' : ''}.`));
    if (b.def.recipes) wrap.append(h('div', { class: 'setrow col' }, h('span', {}, 'Ricetta'), h('div', { class: 'seg' }, ...Object.entries(b.def.recipes).map(([k, r]) => h('button', { class: b.recipe === k ? 'on' : '', onclick: () => { b.recipe = k; this.staff(bid); } }, r.name))),
      h('small', { class: 'dim', html: (() => { const r = b.def.recipes[b.recipe]; return `${Object.entries(r.in).map(([k, v]) => v + ic(k)).join(' ')} → ${Object.entries(r.out).map(([k, v]) => v + ic(k)).join(' ')} (${r.time}s)`; })() })));
    const list = h('div', { class: 'plist' });
    for (const s of [...g.survivors].sort((a, c) => (c.skills[b.def.skill] || 0) - (a.skills[b.def.skill] || 0))) {
      const on = b.staff.includes(s.id);
      list.append(h('button', { class: 'prow' + (on ? ' sel' : ''), onclick: () => { if (on) b.staff = b.staff.filter((i) => i !== s.id); else if (b.staff.length < max) { b.staff.push(s.id); if (b.def.produce && !b.def.produce.open) s.prio.produzione = Math.max(s.prio.produzione, 2); if (b.type === 'infirmary') s.prio.cura = Math.max(s.prio.cura, 2); } else this.app.hud.toast('Posti esauriti', 'warn'); this.staff(bid); } },
        h('span', { class: 'dot', style: { background: PROFESSIONS[s.profession].color } }), h('div', { class: 'pinfo' }, h('b', {}, fullName(s)), h('small', {}, `${PROFESSIONS[s.profession].name} · ${SKILLS[b.def.skill]} ${(s.skills[b.def.skill] || 0).toFixed(1)}${s.role === 'guardia' ? ' · guardia' : ''}`)), h('b', {}, on ? '✔' : '')));
    }
    wrap.append(list);
    if (b.type === 'infirmary') wrap.append(h('div', { class: 'dim small', html: `Pazienti: ${patientsOf(g, b).map((p) => esc(p.first)).join(', ') || 'nessuno'} (${patientsOf(g, b).length}/${capacityOf(b)}) · 🩹 ${g.stock.get('bandages')} · 💊 ${g.stock.get('medicine')}` }));
    if (b.def.produce && b.def.produce.power) wrap.append(h('div', { class: 'dim small' }, `Richiede energia ${b.def.produce.power}: rendimento attuale ${Math.round((0.4 + 0.6 * g.power.ratio) * 100)}%. Costruisci un generatore o pannelli.`));
    return wrap;
  };
  this.open(`Personale — ${b.def.name}`, render(), { back: null }); this.cur = 'staff';
};
P.pen = function (bid) {
  const g = this.g, b = g.buildings.get(bid); if (!b || !b.pen) return;
  const render = () => {
    const pen = b.pen, wrap = h('div', {}), a = pen.species && ANIMALS[pen.species];
    wrap.append(h('div', { class: 'dim small', html: `${a ? `${a.icon} <b>${pen.animals.length}/${PEN_MAX} ${a.name.toLowerCase()}</b> · consumano ~${(a.feed * pen.animals.length).toFixed(1)} cibo e ~${(a.water * pen.animals.length).toFixed(1)} acqua al giorno · producono ${a.prodLabel}` : 'Recinto vuoto: scegli una specie. Un recinto ospita una sola specie.'}<br>Un lavoratore (agricoltura) deve accudirli e raccogliere i prodotti: senza cure gli animali deperiscono. Hai <b>${Math.floor(g.stock.get('money'))} 🪙</b>.` }));
    if (a) wrap.append(h('div', { html: `<div class="kv">Salute media: ${Math.round(pen.animals.reduce((s2, x) => s2 + x.hp, 0) / pen.animals.length)}% · In attesa: ${Object.entries(pen.acc).map(([k, v]) => `${Math.floor(v)} ${k === 'food' ? 'pasti' : k === 'manure' ? 'concime' : k}`).join(', ')}</div>` }));
    const list = h('div', { class: 'plist' });
    for (const [k, an] of Object.entries(ANIMALS)) { const ok = !pen.species || pen.species === k || !pen.animals.length; list.append(h('button', { class: 'prow', disabled: !ok, onclick: () => { const r = buyAnimal(g, b, k); this.app.hud.toast(r.ok ? `${an.name}: acquistato 1 capo` : r.reason, r.ok ? 'ok' : 'warn'); this.pen(bid); } }, h('span', { class: 'dot big' }, an.icon), h('div', { class: 'pinfo' }, h('b', {}, `${an.name} — ${an.cost} 🪙`), h('small', {}, `${an.prodLabel} · cibo ${an.feed}/g · acqua ${an.water}/g · carne ${an.meat}`)))); }
    wrap.append(list);
    wrap.append(h('div', { class: 'cbtns' }, h('button', { class: 'cbtn', disabled: !a, onclick: () => ask('Macellare un capo?', () => { const r = slaughter(g, b); this.app.hud.toast(r.ok ? 'Macellato: carne in magazzino' : r.reason, r.ok ? 'ok' : 'warn'); this.pen(bid); }, { yes: 'Macella' }) }, '🔪 Macella un capo')));
    return wrap;
  };
  this.open('Allevamento', render(), { wide: true }); this.cur = 'pen';
};
export function installPanels2() { return Panels; }
