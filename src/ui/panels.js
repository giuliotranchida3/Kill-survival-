import { h, $, esc, bar } from './dom.js';
import { PROFESSIONS, SKILLS, TRAITS, SKIN_N, HAIR_N } from '../data/people.js';
import { STAGES, RES, BUILDINGS } from '../data/buildings.js';
import { activityOf, fullName } from '../sim/survivors.js';
import { SEASONS } from '../sim/clock.js';
import { listSaves, slotName, saveGame, deleteSave, exportSlot, importSave, SLOT_IDS } from '../core/save.js';

// Finestre modali a tutto schermo (pannelli, salvataggi, impostazioni)
export class Panels {
  constructor(app) { this.app = app; this.el = $('#modal'); this.cur = null; this.timer = null; }
  get g() { return this.app.game; }
  close() { this.cur = null; this.el.hidden = true; this.el.innerHTML = ''; clearInterval(this.timer); this.app.onPanelClosed && this.app.onPanelClosed(); }
  open(title, body, { live, back, wide } = {}) {
    clearInterval(this.timer);
    this.el.hidden = false; this.el.innerHTML = '';
    const head = h('div', { class: 'mhead' }, back ? h('button', { class: 'icon-btn', onclick: back }, '‹') : null, h('h2', {}, title), h('button', { class: 'icon-btn', onclick: () => this.close() }, '✕'));
    const content = h('div', { class: 'mbody' }, body);
    this.el.append(h('div', { class: 'mwin' + (wide ? ' wide' : '') }, head, content));
    if (live) this.timer = setInterval(live, 600);
    return content;
  }

  // ---- Persone ----
  people() {
    const render = () => {
      const g = this.g; const list = h('div', { class: 'plist' });
      const sorted = [...g.survivors];
      for (const s of sorted) {
        const row = h('button', { class: 'prow', onclick: () => this.person(s.id) },
          h('span', { class: 'dot', style: { background: PROFESSIONS[s.profession].color } }),
          h('div', { class: 'pinfo' }, h('b', {}, fullName(s)), h('small', {}, `${PROFESSIONS[s.profession].name} · ${s.age} anni`), h('small', { class: 'act' }, activityOf(g, s))),
          h('div', { class: 'pbars', html: bar('Stan.', s.fatigue, 'fat') + bar('Umore', s.mood, 'mood') }));
        list.append(row);
      }
      return list;
    };
    const body = this.open(`Persone (${this.g.survivors.length})`, render(), { live: () => { if (this.cur === 'people') { body.innerHTML = ''; body.append(render()); } } });
    this.cur = 'people';
  }
  person(id) {
    const g = this.g;
    const render = () => {
      const s = g.survivorById(id); if (!s) return h('div', {}, 'Non disponibile');
      const bed = s.bed ? g.buildings.get(s.bed.b) : null;
      const rel = s.relations.map((r) => { const o = g.survivorById(r.id); return o ? `<li>${r.type[0].toUpperCase() + r.type.slice(1)}: <b>${esc(fullName(o))}</b> <span class="dim">(${r.value})</span></li>` : ''; }).join('') || '<li class="dim">Nessuna relazione</li>';
      const skills = Object.entries(s.skills).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="sk"><span>${SKILLS[k]}</span><div class="sb"><i style="width:${v * 10}%"></i></div><b>${v.toFixed(1)}</b></div>`).join('');
      const traits = s.traits.map((t) => TRAITS[t].name).join(', ');
      return h('div', { class: 'pdet', html: `
        <div class="phead"><span class="dot big" style="background:${PROFESSIONS[s.profession].color}"></span><div><h3>${esc(fullName(s))}</h3><small>${PROFESSIONS[s.profession].name} · ${s.age} anni · ${s.gender === 'M' ? 'uomo' : 'donna'}</small></div></div>
        <div class="cact">${esc(activityOf(g, s))}</div>
        ${bar('Salute', s.health, 'hp')}${bar('Stanchezza', s.fatigue, 'fat')}${bar('Umore', s.mood, 'mood')}
        <div class="dim small">Fame, sete e igiene saranno simulate dalla Fase 2.</div>
        <h4>Aspetto e carattere</h4>
        <ul class="kvl"><li>Carnagione ${SKIN_N[s.look.skin]}, capelli ${HAIR_N[s.look.hair]}</li><li>Personalità: ${traits}</li><li>Paura: ${esc(s.fear)}</li><li>Problemi: ${esc(s.problem)}</li><li>Abitudini: ${esc(s.habit)}</li><li>Alloggio: ${bed ? esc(bed.def.name) : '<b class="bad">nessun letto</b>'}</li><li>Ore di lavoro: ${(s.exp / 17.5).toFixed(1)} h</li></ul>
        <h4>Abilità</h4><div class="skills">${skills}</div>
        <h4>Relazioni</h4><ul class="kvl">${rel}</ul>` });
    };
    const box = h('div', {}, render());
    const wrap = h('div', {}, box, h('div', { class: 'cbtns' }, h('button', { class: 'cbtn', onclick: () => { this.app.view.follow = id; this.app.view.selection = { kind: 'survivor', id }; this.close(); } }, '👁 Mostra sulla mappa')));
    this.open('Scheda personale', wrap, { back: () => this.people(), live: () => { if (this.cur === 'person') box.replaceChildren(render()); } });
    this.cur = 'person';
  }

  // ---- Comunità ----
  community() {
    const render = () => {
      const g = this.g, st = g.stats(); const cur = STAGES[g.stage], nxt = STAGES[g.stage + 1];
      const prog = nxt ? ((g.score - cur.score) / (nxt.score - cur.score)) * 100 : 100;
      const unlock = nxt ? Object.values(BUILDINGS).filter((d) => d.stage === g.stage + 1 && d.cat !== 'hidden').map((d) => d.name).join(', ') : '';
      const homeless = g.survivors.filter((s) => !s.bed).length;
      let res = ''; for (const [k, r] of Object.entries(RES)) res += bar(`${r.icon} ${r.name}`, (g.stock.get(k) / g.stock.cap) * 100, '') + '';
      const free = Math.max(0, st.beds - st.total);
      return h('div', { class: 'pdet', html: `
        <h3>${esc(g.name)}</h3><div class="cact">${cur.name} — giorno ${g.clock.day}, ${SEASONS[g.clock.season]}</div>
        ${nxt ? `<div class="small dim">Prossima fase: <b>${nxt.name}</b> (${Math.floor(g.score)}/${nxt.score} punti)${unlock ? ' — sblocca: ' + unlock : ''}</div>${bar('Progresso', prog, 'fat')}` : ''}
        <h4>Popolazione</h4>
        <ul class="kvl"><li>Abitanti: <b>${st.total}</b></li><li>Al lavoro: <b>${st.working}</b> · A riposo: <b>${st.sleeping}</b> · Liberi: <b>${st.idle}</b></li><li>Disoccupati: ${st.idle} <span class="dim">(senza compiti assegnati)</span></li></ul>
        <h4>Alloggi</h4><ul class="kvl"><li>Letti: <b>${st.beds}</b> per ${st.total} abitanti ${homeless ? `<b class="bad">(${homeless} senza letto)</b>` : `<span class="ok">(${free} liberi)</span>`}</li></ul>
        <h4>Magazzino (capacità ${g.stock.cap} per risorsa)</h4>${res}
        <ul class="kvl"><li>Fame, acqua, energia: <span class="dim">Fase 2 e 6</span></li></ul>
        <h4>Lavori e difese</h4><ul class="kvl"><li>Lavori in coda: <b>${st.tasks}</b></li><li>Recinzioni: <b>${st.fenceN}</b> segmenti, integrità <b>${Math.round(st.fenceHealth * 100)}%</b></li></ul>` });
    };
    const wrap = h('div', {}, render());
    this.open('Comunità', wrap, { live: () => { if (this.cur === 'community') wrap.replaceChildren(render()); } });
    this.cur = 'community';
  }

  // ---- Diario ----
  log() {
    const render = () => { const g = this.g; return h('div', { class: 'logl' }, ...[...g.logs].reverse().map((l) => h('div', { class: 'le ' + l.kind }, h('small', {}, `Giorno ${l.day}`), ' ' + l.text)), g.logs.length ? null : h('div', { class: 'dim' }, 'Nessun evento.')); };
    const wrap = h('div', {}, render());
    this.open('Diario', wrap, { live: () => { if (this.cur === 'log') wrap.replaceChildren(render()); } });
    this.cur = 'log';
  }

  // ---- Salvataggi ----
  saves({ mode = 'load', back } = {}) {
    // mode: 'load' (carica), 'save' (salva su slot), 'manage' (esporta/importa/elimina)
    const render = () => {
      const wrap = h('div', { class: 'slots' });
      for (const { slot, meta } of listSaves()) {
        if (mode === 'save' && slot === 'auto') continue;
        const info = meta ? `<b>${esc(meta.name)}</b><small>Giorno ${meta.day}, ${SEASONS[meta.season]} · ${meta.pop} abitanti · ${esc(meta.stage)}</small><small class="dim">${new Date(meta.time).toLocaleString('it-IT')}</small>` : '<b class="dim">Vuoto</b>';
        const btns = [];
        if (mode === 'load') btns.push(h('button', { class: 'cbtn', disabled: !meta, onclick: () => this.app.loadSlot(slot) }, '▶ Carica'));
        if (mode === 'save') btns.push(h('button', { class: 'cbtn', onclick: () => { if (meta && !confirm(`Sovrascrivere ${slotName(slot)}?`)) return; const r = saveGame(this.g, slot); this.app.hud.toast(r.ok ? `Partita salvata (${slotName(slot)})` : 'Salvato solo in memoria: spazio browser non disponibile', r.ok ? 'ok' : 'warn'); this.saves({ mode, back }); } }, '💾 Salva'));
        if (mode === 'manage') {
          btns.push(h('button', { class: 'cbtn', disabled: !meta, onclick: () => this.download(slot) }, '⬇ Esporta'));
          if (slot !== 'auto') btns.push(h('button', { class: 'cbtn', onclick: () => this.pickImport(slot) }, '⬆ Importa'));
          btns.push(h('button', { class: 'cbtn', disabled: !meta, onclick: () => { if (confirm(`Eliminare ${slotName(slot)}?`)) { deleteSave(slot); this.saves({ mode, back }); } } }, '🗑'));
        }
        wrap.append(h('div', { class: 'slot' }, h('div', { class: 'sinfo' }, h('span', { class: 'sn' }, slotName(slot)), h('div', { html: info })), h('div', { class: 'cbtns' }, ...btns)));
      }
      return wrap;
    };
    const t = mode === 'load' ? 'Carica partita' : mode === 'save' ? 'Salva partita' : 'Gestione salvataggi';
    this.open(t, render(), { back });
    this.cur = 'saves';
  }
  download(slot) {
    const txt = exportSlot(slot); if (!txt) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `rise-of-civilization-${slot}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  pickImport(slot) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { try { const txt = await inp.files[0].text(); importSave(txt, slot); this.app.hud && this.app.hud.toast('Salvataggio importato', 'ok'); } catch (e) { alert('Importazione fallita: ' + e.message); } this.saves({ mode: 'manage' }); };
    inp.click();
  }

  // ---- Impostazioni ----
  settings({ back } = {}) {
    const S = this.app.settings; const save = () => this.app.applySettings();
    const row = (label, ctrl) => h('div', { class: 'setrow' }, h('span', {}, label), ctrl);
    const toggle = (key) => { const b = h('button', { class: 'tgl' + (S[key] ? ' on' : ''), onclick: () => { S[key] = !S[key]; b.classList.toggle('on', S[key]); save(); } }, h('i')); return b; };
    const sel = h('select', { onchange: (e) => { S.autosave = +e.target.value; save(); } }, ...[[0, 'Disattivato'], [30, 'Ogni 30 s'], [60, 'Ogni minuto'], [120, 'Ogni 2 minuti'], [300, 'Ogni 5 minuti']].map(([v, t]) => h('option', { value: v, selected: S.autosave === v }, t)));
    this.open('Impostazioni', h('div', { class: 'settings' },
      row('Autosalvataggio', sel), row('Effetti luce e meteo', toggle('effects')), row('Griglia di costruzione', toggle('grid')), row('Messaggi informativi', toggle('toasts')),
      h('div', { class: 'dim small' }, 'Il gioco si salva anche quando chiudi o nascondi la pagina. Le impostazioni sono memorizzate su questo dispositivo.')), { back });
    this.cur = 'settings';
  }
}
export { SLOT_IDS };
