// Animali da allevamento. feed = cibo/giorno, water = acqua/giorno per capo; prod = produzione giornaliera per capo.
export const ANIMALS = {
  galline: { name: 'Galline', icon: '🐔', cost: 12, feed: 0.1, water: 0.12, prod: { food: 0.55 }, prodLabel: 'uova', meat: 3, size: 0.5 },
  capre:   { name: 'Capre',   icon: '🐐', cost: 30, feed: 0.2, water: 0.3, prod: { food: 0.7, manure: 0.2 }, prodLabel: 'latte', meat: 8, size: 0.7 },
  pecore:  { name: 'Pecore',  icon: '🐑', cost: 35, feed: 0.2, water: 0.3, prod: { wool: 0.5, manure: 0.2 }, prodLabel: 'lana', meat: 9, size: 0.75 },
  maiali:  { name: 'Maiali',  icon: '🐖', cost: 40, feed: 0.35, water: 0.35, prod: { manure: 0.5 }, prodLabel: 'concime', meat: 14, size: 0.8 },
  mucche:  { name: 'Mucche',  icon: '🐄', cost: 70, feed: 0.45, water: 0.6, prod: { food: 1.6, manure: 0.6 }, prodLabel: 'latte', meat: 22, size: 1 },
};
export const PEN_MAX = 8;
