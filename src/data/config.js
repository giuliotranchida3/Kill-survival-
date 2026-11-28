// Costanti globali di gioco
export const CFG = {
  VERSION: 3,
  MAP_W: 80,
  MAP_H: 80,
  STEP: 0.1,               // passo fisso della simulazione (secondi simulati)
  DAY_SECONDS: 420,        // durata di un giorno di gioco a velocità 1x
  HOUR_S: 420 / 24,
  SEASON_DAYS: 8,
  START_HOUR: 6.5,
  START_YARD: { x: 34, y: 36, w: 12, h: 9 },       // recinto iniziale (bordo incluso)
  TERRITORY: { x0: 25, y0: 28, x1: 54, y1: 51 },    // territorio iniziale posseduto
  WALK_SPEED: 1.35,        // tile / secondo
  ROAD_COST: 6,
  BASE_COST: 10,
  MAX_LOG: 60,
};
