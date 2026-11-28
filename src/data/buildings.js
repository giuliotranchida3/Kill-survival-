// Definizioni degli edifici. "lv" = statistiche per livello; lv[n].up = costo per raggiungere quel livello.
export const CATS = [
  { id: 'alloggi', name: 'Alloggi', icon: '🏠' },
  { id: 'magazzino', name: 'Magazzini', icon: '📦' },
  { id: 'cibo', name: 'Cibo e acqua', icon: '🌾' },
  { id: 'servizi', name: 'Servizi', icon: '🚽' },
  { id: 'produzione', name: 'Produzione', icon: '⛏️' },
  { id: 'energia', name: 'Energia', icon: '⚡' },
  { id: 'difesa', name: 'Difesa', icon: '🛡️' },
  { id: 'infra', name: 'Infrastrutture', icon: '🛤️' },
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
  pen: {
    name: 'Recinto animali', cat: 'cibo', desc: 'Allevamento di galline, capre, pecore, maiali o mucche (max 8). Servono cibo, acqua e cure. Animali acquistabili con le monete.',
    w: 4, h: 3, cost: { wood: 30, scrap: 4 }, time: 26, skill: 'agricoltura', stage: 1, value: 14, walk: false, pen: true,
    lv: [{ hp: 90 }],
  },
  well: {
    name: 'Pozzo manuale', cat: 'cibo', desc: 'Un lavoratore attinge acqua potabile (+8 per ciclo). Si beve e ci si lava qui.',
    w: 1, h: 1, cost: { wood: 8, stone: 14 }, time: 18, skill: 'muratura', stage: 0, value: 8, capWater: 40,
    produce: { out: { water: 8 }, time: 9, open: true }, serve: { drink: { slots: 2 }, wash: { slots: 1, water: 2, gain: 40 } },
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
  // --- Produzione ---
  sawmill: {
    name: 'Segheria', cat: 'produzione', desc: 'I boscaioli assegnati producono legname. Con più livelli ne produce di più. Serve energia per il ritmo pieno.',
    w: 3, h: 2, cost: { wood: 40, scrap: 15, stone: 5 }, time: 36, skill: 'falegnameria', stage: 1, value: 24, shelter: 0.3, staff: 2,
    produce: { out: { wood: 6 }, time: 12, power: 8, stock: 'wood' },
    lv: [{ hp: 140, prod: 1 }, { hp: 200, prod: 1.6, up: { cost: { wood: 30, scrap: 15, gears: 2 }, time: 30 } }, { hp: 260, prod: 2.3, up: { cost: { wood: 50, iron: 10, gears: 5 }, time: 45 } }],
  },
  mine: {
    name: 'Miniera', cat: 'produzione', desc: 'Estrae ferro, minerali e ingranaggi. Richiede minatori assegnati ed energia.',
    w: 3, h: 3, cost: { wood: 50, stone: 30, scrap: 20 }, time: 60, skill: 'muratura', stage: 1, value: 40, shelter: 0.1, staff: 3,
    produce: { out: { iron: 3, ore: 2, gears: 1 }, time: 14, power: 15, stock: 'iron' },
    lv: [{ hp: 180, prod: 1 }, { hp: 260, prod: 1.6, up: { cost: { wood: 40, stone: 30, scrap: 20, gears: 3 }, time: 40 } }, { hp: 340, prod: 2.3, up: { cost: { stone: 50, iron: 25, gears: 8 }, time: 60 } }],
  },
  workshop: {
    name: 'Officina', cat: 'produzione', desc: 'Trasforma le risorse: ingranaggi, munizioni, armi e bende. Scegli la ricetta dalla scheda.',
    w: 3, h: 2, cost: { wood: 40, scrap: 30, iron: 10 }, time: 50, skill: 'meccanica', stage: 2, value: 34, shelter: 0.3, staff: 2,
    produce: { out: {}, time: 12, power: 12, recipes: true },
    recipes: {
      gears: { name: 'Ingranaggi', in: { iron: 2, scrap: 1 }, out: { gears: 1 }, time: 12 },
      ammo: { name: 'Munizioni', in: { iron: 1, scrap: 1 }, out: { ammo: 6 }, time: 10 },
      weapons: { name: 'Armi', in: { iron: 4, gears: 1, wood: 2 }, out: { weapons: 1 }, time: 26 },
      bandages: { name: 'Bende', in: { wood: 1, water: 1 }, out: { bandages: 3 }, time: 8 },
    },
    lv: [{ hp: 150, prod: 1 }, { hp: 210, prod: 1.5, up: { cost: { wood: 30, iron: 15, gears: 4 }, time: 36 } }],
  },
  infirmary: {
    name: 'Infermeria', cat: 'servizi', desc: 'Cura feriti e malati con medicine e bende. Servono medici assegnati. Migliorala per più letti.',
    w: 3, h: 2, cost: { wood: 45, stone: 10, scrap: 15 }, time: 44, skill: 'costruzione', stage: 1, value: 30, shelter: 0.8, staff: 2,
    lv: [{ hp: 150, patients: 2 }, { hp: 210, patients: 4, up: { cost: { wood: 30, stone: 10, gears: 2 }, time: 30 } }, { hp: 270, patients: 6, up: { cost: { wood: 40, iron: 10, gears: 5 }, time: 45 } }],
  },
  // --- Energia ---
  generator: {
    name: 'Generatore', cat: 'energia', desc: 'Produce 30 di energia bruciando carburante (0,5/ora) solo quando serve.',
    w: 2, h: 1, cost: { scrap: 20, iron: 10 }, time: 24, skill: 'meccanica', stage: 1, value: 20,
    power: { supply: 30, fuel: 0.5 }, lv: [{ hp: 90 }],
  },
  solar: {
    name: 'Pannello solare', cat: 'energia', desc: 'Produce fino a 10 di energia con il sole.',
    w: 2, h: 1, cost: { scrap: 10, iron: 6, gears: 4 }, time: 20, skill: 'elettricita', stage: 2, value: 18,
    power: { supply: 10, solar: true }, lv: [{ hp: 60 }],
  },
  wind: {
    name: 'Turbina eolica', cat: 'energia', desc: 'Produce fino a 14 di energia, più col maltempo.',
    w: 1, h: 1, cost: { scrap: 15, iron: 10, gears: 6 }, time: 30, skill: 'elettricita', stage: 2, value: 22,
    power: { supply: 14, wind: true }, lv: [{ hp: 80 }],
  },
  biomass: {
    name: 'Centrale a biomassa', cat: 'energia', desc: 'Produce 25 di energia bruciando legna (0,8/ora) solo quando serve.',
    w: 2, h: 2, cost: { stone: 20, iron: 12, gears: 6, wood: 20 }, time: 44, skill: 'meccanica', stage: 2, value: 30,
    power: { supply: 25, wood: 0.8 }, lv: [{ hp: 130 }],
  },
  // --- Difesa ---
  barricade: {
    name: 'Barricata', cat: 'difesa', desc: 'Assi e rottami: economica, poco resistente. Trascina per tracciare.',
    w: 1, h: 1, cost: { wood: 4, scrap: 2 }, time: 4, skill: 'falegnameria', stage: 0, value: 0.6, kind: 'fence', style: 'barricade', line: true,
    lv: [{ hp: 75 }],
  },
  fence_metal: {
    name: 'Recinzione metallica', cat: 'difesa', desc: 'Rete e pali d\'acciaio: resiste molto più del legno.',
    w: 1, h: 1, cost: { scrap: 4, iron: 1 }, time: 5, skill: 'fabbro', stage: 1, value: 1, kind: 'fence', style: 'metal', line: true,
    lv: [{ hp: 130 }],
  },
  wall_concrete: {
    name: 'Muro di cemento', cat: 'difesa', desc: 'Blocchi di cemento. Molto resistente.',
    w: 1, h: 1, cost: { stone: 4, scrap: 1 }, time: 8, skill: 'muratura', stage: 2, value: 1.5, kind: 'fence', style: 'wall', line: true,
    lv: [{ hp: 240 }],
  },
  wall_reinforced: {
    name: 'Muro rinforzato', cat: 'difesa', desc: 'Cemento armato: quasi impossibile da sfondare per gli zombie.',
    w: 1, h: 1, cost: { stone: 5, iron: 2 }, time: 11, skill: 'muratura', stage: 3, value: 2.2, kind: 'fence', style: 'wall2', line: true,
    lv: [{ hp: 420 }],
  },
  gate_metal: {
    name: 'Cancello metallico', cat: 'difesa', desc: 'Cancello blindato per il perimetro.',
    w: 1, h: 1, cost: { scrap: 8, iron: 3 }, time: 10, skill: 'fabbro', stage: 2, value: 5, kind: 'gate', style: 'metal', walk: true,
    lv: [{ hp: 220 }],
  },
  tower: {
    name: 'Torre di guardia', cat: 'difesa', desc: 'Una guardia di vedetta spara da qui con raggio maggiore.',
    w: 1, h: 1, cost: { wood: 40, scrap: 10 }, time: 26, skill: 'falegnameria', stage: 1, value: 14, post: true,
    lv: [{ hp: 130 }, { hp: 200, up: { cost: { wood: 30, scrap: 15, iron: 4 }, time: 24 } }],
  },
  turret: {
    name: 'Torretta', cat: 'difesa', desc: 'Spara da sola ai nemici vicini. Consuma munizioni.',
    w: 1, h: 1, cost: { iron: 10, gears: 4, scrap: 12 }, time: 28, skill: 'meccanica', stage: 2, value: 22,
    turret: { range: 7, dmg: 9, cd: 1.1 }, lv: [{ hp: 120 }, { hp: 170, up: { cost: { iron: 8, gears: 4 }, time: 20 } }],
  },
  trap: {
    name: 'Trappola', cat: 'difesa', desc: 'Ferisce i nemici che ci passano sopra (3 usi).',
    w: 1, h: 1, cost: { wood: 4, scrap: 6 }, time: 6, skill: 'costruzione', stage: 1, value: 2, kind: 'trap', walk: true, flat: true, line: true,
    trap: { dmg: 40, uses: 3 }, lv: [{ hp: 30 }],
  },
  barracks: {
    name: 'Caserma', cat: 'difesa', desc: 'Alloggio e addestramento delle guardie (6 letti, addestramento al combattimento).',
    w: 3, h: 2, cost: { wood: 50, stone: 20, scrap: 20 }, time: 55, skill: 'costruzione', stage: 2, value: 36, shelter: 0.8, barracks: true,
    lv: [{ hp: 240, beds: 6 }],
  },
  prison: {
    name: 'Prigione', cat: 'difesa', desc: 'Celle per ladri e traditori catturati (3 posti).',
    w: 2, h: 2, cost: { stone: 30, scrap: 20, wood: 10 }, time: 40, skill: 'muratura', stage: 2, value: 22, cells: 3,
    lv: [{ hp: 260 }],
  },
  command: {
    name: 'Centro di comando', cat: 'difesa', desc: 'Coordina la difesa: +20% danno delle guardie e radar delle minacce.',
    w: 2, h: 2, cost: { stone: 30, iron: 15, gears: 6, scrap: 15 }, time: 60, skill: 'elettricita', stage: 3, value: 42, command: true,
    lv: [{ hp: 300 }],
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
  wood: { name: 'Legno', icon: '🪵', price: 2 },
  stone: { name: 'Pietra', icon: '🪨', price: 2 },
  scrap: { name: 'Metallo', icon: '⚙️', price: 3 },
  food: { name: 'Cibo', icon: '🍲', price: 2 },
  water: { name: 'Acqua', icon: '💧', price: 1 },
  iron: { name: 'Ferro', icon: '⛓️', price: 5 },
  ore: { name: 'Minerali', icon: '💎', price: 4 },
  gears: { name: 'Ingranaggi', icon: '🔧', price: 14 },
  fuel: { name: 'Carburante', icon: '⛽', price: 8 },
  ammo: { name: 'Munizioni', icon: '🎯', price: 4 },
  medicine: { name: 'Medicine', icon: '💊', price: 20 },
  bandages: { name: 'Bende', icon: '🩹', price: 6 },
  weapons: { name: 'Armi', icon: '🔫', price: 60 },
  wool: { name: 'Lana', icon: '🧶', price: 5 },
  fertilizer: { name: 'Concime', icon: '💩', price: 3 },
  money: { name: 'Monete', icon: '🪙', price: 1 },
};
export const CORE_RES = ['wood', 'stone', 'scrap', 'food', 'water', 'money', 'medicine'];
