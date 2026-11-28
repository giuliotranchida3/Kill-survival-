// Definizioni degli edifici. "lv" = statistiche per livello; lv[n].up = costo per raggiungere quel livello.
export const CATS = [
  { id: 'alloggi', name: 'Alloggi', icon: '🏠' },
  { id: 'magazzino', name: 'Magazzini', icon: '📦' },
  { id: 'difesa', name: 'Recinzioni', icon: '🚧' },
  { id: 'infra', name: 'Infrastrutture', icon: '🛤️' },
  { id: 'cibo', name: 'Cibo e acqua', icon: '🌾' },
  { id: 'servizi', name: 'Servizi', icon: '🚽' },
];

export const BUILDINGS = {
  bedroll: {
    name: 'Giaciglio', cat: 'alloggi', desc: 'Una coperta stesa a terra. Riposo scarso, ma costa quasi nulla.',
    w: 1, h: 1, cost: { wood: 3 }, time: 5, skill: 'costruzione', stage: 0, value: 2, shelter: 0.1, walk: true,
    lv: [{ hp: 20, beds: 1 }],
  },
  tent: {
    name: 'Tenda', cat: 'alloggi', desc: 'Rifugio di tela. Ripara dalla pioggia e ospita 2 persone.',
    w: 2, h: 2, cost: { wood: 8, scrap: 3 }, time: 14, skill: 'costruzione', stage: 0, value: 8, shelter: 0.5,
    lv: [{ hp: 60, beds: 2 }, { hp: 90, beds: 3, up: { cost: { wood: 6, scrap: 2 }, time: 10 } }],
  },
  shack: {
    name: 'Baracca', cat: 'alloggi', desc: 'Dormitorio di assi e lamiera. Ospita 4 persone (6 migliorata).',
    w: 3, h: 2, cost: { wood: 30, scrap: 10 }, time: 40, skill: 'falegnameria', stage: 0, value: 22, shelter: 0.8,
    lv: [{ hp: 150, beds: 4 }, { hp: 220, beds: 6, up: { cost: { wood: 20, scrap: 8 }, time: 30 } }],
  },
  house_wood: {
    name: 'Casa in legno', cat: 'alloggi', desc: 'Casa solida per una famiglia: 6 letti, ottimo riparo.',
    w: 3, h: 3, cost: { wood: 60, stone: 10, scrap: 15 }, time: 80, skill: 'falegnameria', stage: 1, value: 45, shelter: 1,
    lv: [{ hp: 260, beds: 6 }, { hp: 340, beds: 8, up: { cost: { wood: 30, stone: 10, scrap: 10 }, time: 50 } }],
  },
  storage: {
    name: 'Deposito', cat: 'magazzino', desc: 'Capanno per le scorte: +100 capacità per ogni risorsa.',
    w: 2, h: 2, cost: { wood: 20, scrap: 6 }, time: 22, skill: 'falegnameria', stage: 0, value: 12,
    lv: [{ hp: 100, cap: 100 }, { hp: 140, cap: 180, up: { cost: { wood: 15, scrap: 4 }, time: 16 } }],
  },
  storage_large: {
    name: 'Magazzino grande', cat: 'magazzino', desc: 'Grande magazzino in legno e lamiera: +300 capacità.',
    w: 3, h: 3, cost: { wood: 60, stone: 20, scrap: 15 }, time: 50, skill: 'falegnameria', stage: 1, value: 35,
    lv: [{ hp: 200, cap: 300 }],
  },
  fence_wood: {
    name: 'Recinzione di legno', cat: 'difesa', desc: 'Si trascina per tracciare un perimetro. Blocca il passaggio.',
    w: 1, h: 1, cost: { wood: 2 }, time: 3.5, skill: 'falegnameria', stage: 0, value: 0.4, kind: 'fence', line: true,
    lv: [{ hp: 40 }, { hp: 90, up: { cost: { wood: 2, scrap: 1 }, time: 3 } }],
  },
  gate_wood: {
    name: 'Cancello di legno', cat: 'difesa', desc: 'Lascia passare i tuoi abitanti. Va inserito in un perimetro.',
    w: 1, h: 1, cost: { wood: 5, scrap: 2 }, time: 6, skill: 'falegnameria', stage: 0, value: 3, kind: 'gate', walk: true,
    lv: [{ hp: 60 }, { hp: 120, up: { cost: { wood: 4, scrap: 2 }, time: 5 } }],
  },
  road: {
    name: 'Sentiero', cat: 'infra', desc: 'Terra battuta e ghiaia: si cammina più veloci. Trascina per tracciare.',
    w: 1, h: 1, cost: { stone: 1 }, time: 2, skill: 'muratura', stage: 0, value: 0.2, kind: 'road', line: true, walk: true, flat: true,
    lv: [{ hp: 20 }],
  },
  campfire: {
    name: 'Falò', cat: 'infra', desc: 'Illumina la notte; ci si siede a mangiare (3 posti).',
    w: 1, h: 1, cost: { wood: 5, stone: 3 }, time: 6, skill: 'costruzione', stage: 0, value: 3, light: 6, walk: false,
    serve: { eat: { slots: 3, mul: 0.9 } }, lv: [{ hp: 30 }],
  },
  // --- Fase 2 ---
  well: {
    name: 'Pozzo manuale', cat: 'cibo', desc: 'Un lavoratore attinge acqua potabile (+8 per ciclo). Si beve e ci si lava qui.',
    w: 1, h: 1, cost: { wood: 8, stone: 14 }, time: 18, skill: 'muratura', stage: 0, value: 8, capWater: 40,
    produce: { res: 'water', amount: 8, time: 9 }, serve: { drink: { slots: 2 }, wash: { slots: 1, water: 2, gain: 40 } },
    lv: [{ hp: 90 }],
  },
  cistern: {
    name: 'Cisterna', cat: 'cibo', desc: 'Raccoglie la pioggia (+3 acqua/ora sotto la pioggia) e aumenta la capacità d\'acqua di 200.',
    w: 2, h: 2, cost: { wood: 10, stone: 20, scrap: 6 }, time: 30, skill: 'muratura', stage: 0, value: 14, capWater: 200, rain: 3,
    serve: { drink: { slots: 2 } }, lv: [{ hp: 120 }],
  },
  kitchen_wood: {
    name: 'Cucina in legno', cat: 'servizi', desc: 'Cucina comune coperta: 4 posti, pasti più sostanziosi.',
    w: 3, h: 2, cost: { wood: 40, stone: 10, scrap: 8 }, time: 38, skill: 'falegnameria', stage: 1, value: 22, shelter: 0.4,
    serve: { eat: { slots: 4, mul: 1.2, mood: 3 } }, lv: [{ hp: 140 }],
  },
  bathroom: {
    name: 'Bagno comune', cat: 'servizi', desc: 'Due latrine e due docce (usa 3 acqua per lavarsi).',
    w: 2, h: 2, cost: { wood: 30, stone: 10, scrap: 12 }, time: 34, skill: 'falegnameria', stage: 1, value: 20, shelter: 0.3,
    serve: { toilet: { slots: 2 }, wash: { slots: 2, water: 3, gain: 70 } }, lv: [{ hp: 120 }],
  },
  house_prefab: {
    name: 'Casa prefabbricata', cat: 'alloggi', desc: 'Moduli di lamiera e pannelli: 8 letti, ottimo riparo.',
    w: 4, h: 3, cost: { wood: 40, stone: 20, scrap: 40 }, time: 70, skill: 'costruzione', stage: 2, value: 55, shelter: 1,
    lv: [{ hp: 320, beds: 8 }],
  },
  // --- strutture iniziali (non costruibili dal menu; funzione completa nelle fasi successive) ---
  garden: {
    name: 'Orto', cat: 'cibo', desc: 'Campo coltivabile 4×3: prepara, semina, irriga e raccogli. Scegli la coltura dalla scheda.',
    w: 4, h: 3, cost: { wood: 14 }, time: 25, skill: 'agricoltura', stage: 0, value: 10, walk: true, flat: true, field: true,
    lv: [{ hp: 60 }],
  },
  kitchen_basic: {
    name: 'Cucinino', cat: 'servizi', desc: 'Piano cottura improvvisato: gli abitanti vi mangiano (2 posti).',
    w: 2, h: 2, cost: { wood: 10, scrap: 4 }, time: 15, skill: 'falegnameria', stage: 0, value: 8, shelter: 0.3,
    serve: { eat: { slots: 2, mul: 1 } }, lv: [{ hp: 70 }],
  },
  latrine: {
    name: 'Latrina', cat: 'servizi', desc: 'Servizio igienico rudimentale (1 posto). Senza servizi la comunità si ammala.',
    w: 1, h: 1, cost: { wood: 6 }, time: 8, skill: 'falegnameria', stage: 0, value: 4,
    serve: { toilet: { slots: 1 } }, lv: [{ hp: 40 }],
  },
  storage_basic: {
    name: 'Deposito improvvisato', cat: 'hidden', desc: 'Casse e teli: +100 capacità.',
    w: 2, h: 2, cost: { wood: 12, scrap: 2 }, time: 14, skill: 'falegnameria', stage: 0, value: 10,
    lv: [{ hp: 70, cap: 100 }],
  },
};
for (const [k, d] of Object.entries(BUILDINGS)) { d.id = k; d.kind ||= 'building'; }

export const STAGES = [
  { name: 'Piccolo orto', score: 0 },
  { name: 'Accampamento', score: 180 },
  { name: 'Insediamento protetto', score: 420 },
  { name: 'Villaggio', score: 900 },
  { name: 'Comunità autosufficiente', score: 1700 },
  { name: 'Cittadina', score: 3000 },
  { name: 'Città sviluppata', score: 5000 },
];

export const lvStats = (def, level) => def.lv[Math.min(level, def.lv.length - 1)];
export const sizeOf = (def, rot) => (rot & 1 ? { w: def.h, h: def.w } : { w: def.w, h: def.h });

// Ostacoli naturali / rovine rimovibili dai superstiti
export const OBJ = { NONE: 0, TREE: 1, BUSH: 2, ROCK: 3, RUBBLE: 4, CAR: 5, RUIN: 6, DEAD: 7 };
export const OBSTACLES = {
  [OBJ.TREE]: { name: 'Albero', time: 7, skill: 'falegnameria', yield: { wood: [4, 6] }, block: true, tool: 'axe' },
  [OBJ.BUSH]: { name: 'Cespuglio', time: 2, skill: 'agricoltura', yield: { wood: [0, 1] }, block: false, tool: 'hand' },
  [OBJ.ROCK]: { name: 'Roccia', time: 10, skill: 'muratura', yield: { stone: [5, 8] }, block: true, tool: 'pick' },
  [OBJ.RUBBLE]: { name: 'Macerie', time: 6, skill: 'costruzione', yield: { stone: [2, 4], scrap: [1, 3] }, block: true, tool: 'shovel' },
  [OBJ.CAR]: { name: 'Auto abbandonata', time: 14, skill: 'meccanica', yield: { scrap: [8, 12] }, block: true, tool: 'pick' },
  [OBJ.RUIN]: { name: 'Muro in rovina', time: 12, skill: 'muratura', yield: { stone: [4, 7], scrap: [1, 3] }, block: true, tool: 'pick' },
  [OBJ.DEAD]: { name: 'Albero secco', time: 3, skill: 'falegnameria', yield: { wood: [1, 2] }, block: false, tool: 'axe' },
};
export const RES = {
  wood: { name: 'Legno', icon: '🪵' },
  stone: { name: 'Pietra', icon: '🪨' },
  scrap: { name: 'Metallo', icon: '⚙️' },
  food: { name: 'Cibo', icon: '🍲' },
  water: { name: 'Acqua', icon: '💧' },
};
