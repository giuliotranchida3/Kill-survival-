import { CFG } from '../data/config.js';
export const JOB_CATS = {
  costruzione: { name: 'Costruzione', icon: '🔨' }, dissodamento: { name: 'Dissodare', icon: '🪓' }, agricoltura: { name: 'Agricoltura', icon: '🌾' },
  produzione: { name: 'Produzione', icon: '⛏️' }, cura: { name: 'Cura', icon: '🩺' },
};
export const SHIFTS = { giorno: 'Giorno', notte: 'Notte', sempre: 'Sempre' };
const MAIN = { agricoltore: 'agricoltura', cuoco: 'agricoltura', medico: 'cura', muratore: 'costruzione', artigiano: 'costruzione', falegname: 'produzione', boscaiolo: 'produzione', minatore: 'produzione', meccanico: 'produzione', elettricista: 'produzione', fabbro: 'produzione', cacciatore: 'dissodamento', esploratore: 'dissodamento' };
export function defaultPrio(profession) { const p = { costruzione: 2, dissodamento: 2, agricoltura: 2, produzione: 2, cura: 2 }; const m = MAIN[profession]; if (m) p[m] = 3; return p; }
export function catOf(t) {
  switch (t.type) {
    case 'build': case 'demolish': case 'repair': case 'upgrade': case 'extinguish': return 'costruzione';
    case 'clear': return 'dissodamento';
    case 'prepare': case 'sow': case 'water': case 'harvest': case 'tend': return 'agricoltura';
    case 'produce': return 'produzione';
    case 'treat': return 'cura';
  }
  return 'costruzione';
}
// finestra di lavoro giornaliera derivata dall'orario di lavoro scelto dal governo
export function workWindow(g) { const hrs = g.gov ? g.gov.hours : 8; return { from: 6, to: 6 + hrs + 3 }; }
export function onShift(g, s) {
  if (g.gov && g.gov.emergency) return true;
  if (s.shift === 'sempre') return true;
  const h = g.clock.hour, w = workWindow(g), day = h >= w.from && h < w.to;
  return s.shift === 'notte' ? !day : day;
}
export function jobSummary(s) { return Object.entries(s.prio).filter(([, v]) => v >= 3).map(([k]) => JOB_CATS[k].name).join(', ') || 'Nessuna priorità alta'; }
// priorità immediata per un nuovo arrivato
export function applyPreset(g, s, preset) {
  for (const k in s.prio) s.prio[k] = 1;
  if (preset === 'guardia') { s.role = 'guardia'; return; }
  s.role = 'civile'; s.prio[preset] = 3;
}
export const POLICY_HOURS = [6, 8, 10];
export { CFG };

// ---- addestramento: insegnare nuove professioni ----
export const PROF_BY_SKILL = { falegnameria: 'falegname', muratura: 'muratore', agricoltura: 'agricoltore', medicina: 'medico', combattimento: 'soldato', meccanica: 'meccanico', elettricita: 'elettricista', fabbro: 'fabbro', cucina: 'cuoco', caccia: 'cacciatore', esplorazione: 'esploratore', artigianato: 'artigiano' };
export function canTeach(teacher, student, skill) { return teacher.id !== student.id && (teacher.skills[skill] || 0) >= 5 && (teacher.skills[skill] || 0) >= (student.skills[skill] || 0) + 1.5 && !teacher.away && !student.away; }
export function startTraining(g, teacher, student, skill) {
  if (!canTeach(teacher, student, skill)) return false;
  student.training = { skill, teacher: teacher.id }; g.log(`${teacher.first} insegna ${skill} a ${student.first}.`, 'info'); return true;
}
// moltiplicatore XP: 4x quando lo studente lavora con la competenza insegnata e il maestro è presente
export function trainingMult(g, s, skill) {
  const tr = s.training; if (!tr || tr.skill !== skill) return 1;
  const t = g.survivorById(tr.teacher); if (!t || t.away || (t.skills[skill] || 0) < (s.skills[skill] || 0) + 0.8) { s.training = null; return 1; }
  return 4;
}
export function checkProfession(g, s, skill) {
  const prof = PROF_BY_SKILL[skill]; if (!prof || s.profession === prof) return;
  if ((s.skills[skill] || 0) >= 6) {
    s.profession = prof; s.training = null; s.faction = ''; g.log(`${s.first} ${s.last} ha imparato un nuovo mestiere: ${prof}.`, 'ok');
    s.prio = { ...s.prio, ...defaultPrio(prof) };
  }
}
