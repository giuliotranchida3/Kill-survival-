export const FIRST_M = ['Marco', 'Luca', 'Matteo', 'Andrea', 'Paolo', 'Giorgio', 'Enrico', 'Davide', 'Stefano', 'Franco', 'Nicola', 'Bruno', 'Carlo', 'Tommaso', 'Elia', 'Mario'];
export const FIRST_F = ['Giulia', 'Chiara', 'Elena', 'Sara', 'Marta', 'Laura', 'Anna', 'Francesca', 'Irene', 'Silvia', 'Rosa', 'Beatrice', 'Ilaria', 'Lucia', 'Teresa', 'Nadia'];
export const LAST = ['Rossi', 'Bianchi', 'Ferrari', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rinaldi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Leone', 'Serra', 'Pellegrini', 'Vitale'];

export const SKILLS = {
  costruzione: 'Costruzione', falegnameria: 'Falegnameria', muratura: 'Muratura', agricoltura: 'Agricoltura',
  medicina: 'Medicina', combattimento: 'Combattimento', meccanica: 'Meccanica', elettricita: 'Elettricità',
  fabbro: 'Fabbro', cucina: 'Cucina', caccia: 'Caccia', esplorazione: 'Esplorazione', artigianato: 'Artigianato',
};

export const PROFESSIONS = {
  agricoltore: { name: 'Agricoltore', color: '#7a9a3a', main: { agricoltura: [5, 7], costruzione: [1, 2] } },
  medico: { name: 'Medico', color: '#d8d8d8', main: { medicina: [6, 8], costruzione: [0, 1] } },
  soldato: { name: 'Soldato', color: '#5a6a4a', main: { combattimento: [6, 8], esplorazione: [2, 3], costruzione: [1, 2] } },
  muratore: { name: 'Muratore', color: '#c8923a', main: { muratura: [6, 8], costruzione: [5, 6] } },
  falegname: { name: 'Falegname', color: '#a8683a', main: { falegnameria: [6, 8], costruzione: [4, 5] } },
  meccanico: { name: 'Meccanico', color: '#3a6aa8', main: { meccanica: [6, 8], costruzione: [2, 3] } },
  elettricista: { name: 'Elettricista', color: '#d8c83a', main: { elettricita: [6, 8], costruzione: [2, 2] } },
  fabbro: { name: 'Fabbro', color: '#6a4a4a', main: { fabbro: [6, 8], meccanica: [2, 3], costruzione: [2, 3] } },
  cuoco: { name: 'Cuoco', color: '#e8e8e0', main: { cucina: [6, 8], agricoltura: [1, 2] } },
  cacciatore: { name: 'Cacciatore', color: '#7a5a3a', main: { caccia: [6, 8], esplorazione: [3, 4] } },
  esploratore: { name: 'Esploratore', color: '#3a8a8a', main: { esplorazione: [6, 8], caccia: [2, 3] } },
  boscaiolo: { name: 'Boscaiolo', color: '#4a7a3a', main: { falegnameria: [6, 8], costruzione: [2, 3] } },
  minatore: { name: 'Minatore', color: '#7a7a8a', main: { muratura: [6, 8], meccanica: [2, 3], costruzione: [2, 3] } },
  combattente: { name: 'Combattente', color: '#6a3a3a', main: { combattimento: [6, 8], caccia: [1, 3] } },
  artigiano: { name: 'Artigiano', color: '#9a5a9a', main: { artigianato: [6, 8], costruzione: [3, 3] } },
};

// workMul: velocità lavoro; fatMul: accumulo stanchezza; mood: umore base; resto = informativo (usato nelle fasi successive)
export const TRAITS = {
  laborioso: { name: 'Laborioso', workMul: 1.1 },
  pigro: { name: 'Pigro', workMul: 0.9 },
  robusto: { name: 'Robusto', fatMul: 0.85 },
  fragile: { name: 'Fragile', fatMul: 1.15 },
  ottimista: { name: 'Ottimista', mood: 8 },
  pessimista: { name: 'Pessimista', mood: -8 },
  coraggioso: { name: 'Coraggioso' },
  pauroso: { name: 'Pauroso' },
  socievole: { name: 'Socievole', mood: 3 },
  solitario: { name: 'Solitario' },
};
export const TRAIT_KEYS = Object.keys(TRAITS);

export const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#9a6640', '#6e4528', '#f6d9c0'];
export const SKIN_N = ['molto chiara', 'chiara', 'olivastra', 'scura', 'molto scura', 'pallida'];
export const HAIR = ['#2a1d14', '#5a3a22', '#8a6234', '#d6b25a', '#a8321f', '#8d8d8d'];
export const HAIR_N = ['neri', 'castani', 'castano chiaro', 'biondi', 'rossi', 'grigi'];
export const PROBLEMS = ['nessuno in particolare', 'insonnia', 'ansia', 'dolore alla schiena', 'tosse cronica', 'lutto recente', 'senso di colpa'];
export const FEARS = ['il buio', 'gli spazi chiusi', 'il fuoco', 'i rumori forti', 'l\'acqua alta', 'la solitudine'];
export const HABITS = ['fuma sigarette arrotolate', 'beve troppo caffè', 'nessuna', 'mastica gomma', 'rosicchia le unghie'];
