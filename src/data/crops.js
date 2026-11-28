// Colture. days = giorni di gioco per maturare a ritmo pieno; water = frazione di umidità consumata al giorno;
// seasons = stagioni in cui si può seminare (0 primavera, 1 estate, 2 autunno, 3 inverno); yield = pasti per tile di campo.
export const CROPS = {
  patate:   { name: 'Patate',    icon: '🥔', days: 5, water: 0.45, seasons: [0, 1, 2], yield: 2.2, prep: 10, sow: 9,  harvest: 14, hardy: false, color: '#c9a35a' },
  mais:     { name: 'Mais',      icon: '🌽', days: 7, water: 0.6,  seasons: [0, 1],    yield: 2.5, prep: 10, sow: 9,  harvest: 16, hardy: false, color: '#e6c84a' },
  grano:    { name: 'Grano',     icon: '🌾', days: 8, water: 0.35, seasons: [0, 2],    yield: 1.9, prep: 10, sow: 8,  harvest: 18, hardy: true,  color: '#d8b95a' },
  pomodori: { name: 'Pomodori',  icon: '🍅', days: 6, water: 0.9,  seasons: [0, 1],    yield: 2.0, prep: 10, sow: 10, harvest: 15, hardy: false, color: '#d8402e' },
  carote:   { name: 'Carote',    icon: '🥕', days: 5, water: 0.5,  seasons: [0, 1, 2], yield: 2.0, prep: 10, sow: 9,  harvest: 14, hardy: false, color: '#e8862a' },
  insalata: { name: 'Insalata',  icon: '🥬', days: 3, water: 0.7,  seasons: [0, 1, 2], yield: 1.2, prep: 8,  sow: 7,  harvest: 10, hardy: false, color: '#7ac85a' },
  cipolle:  { name: 'Cipolle',   icon: '🧅', days: 5, water: 0.35, seasons: [0, 2],    yield: 1.8, prep: 10, sow: 8,  harvest: 13, hardy: true,  color: '#d8b8a0' },
  fagioli:  { name: 'Fagioli',   icon: '🫘', days: 5, water: 0.45, seasons: [0, 1],    yield: 1.9, prep: 10, sow: 9,  harvest: 15, hardy: false, color: '#8a6a4a' },
  zucche:   { name: 'Zucche',    icon: '🎃', days: 8, water: 0.6,  seasons: [0, 1],    yield: 3.0, prep: 12, sow: 10, harvest: 18, hardy: false, color: '#e8902a' },
  frutta:   { name: 'Frutta',    icon: '🍎', days: 7, water: 0.55, seasons: [0, 1, 2], yield: 2.4, prep: 12, sow: 12, harvest: 16, hardy: false, color: '#d8504a' },
};
export const CROP_KEYS = Object.keys(CROPS);
