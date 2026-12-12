// Totes les regles numèriques i recompenses, en un sol lloc.
export const CONFIG = {
  startLife: 20, maxManaCap: 10, boardLimit: 10,
  deckSize: 20, startHand: 3, drawPerTurn: 1, maxCopiesInDeck: 5,
  rewards: { pointsPerWin: 50, packCost: 100, cardsPerPack: 3 }, // sobre = 2 victòries
  deckBuilderUnlockTypes: 20,
  cardImageDir: '../cards/', cardImageExt: 'png', // ajusta-ho a les teves imatges
  cardBackImage: null, // PENDENT: ruta del dors comú, p. ex. 'assets/cartes/dors.png'
};
