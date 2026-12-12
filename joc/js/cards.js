// Base de dades de cartes. Edita aquí estadístiques i habilitats.
// onEnter: draw | damage(enemy|randomEnemy|allEnemies) | heal | bounce(maxAttack) | silence
export const CARDS = {
  Albus_Dumbledore_1: { name: 'Albus Dumbledore', type: 'char', cost: 6, attack: 3, health: 8, text: 'En entrar, roba 2 cartes.', onEnter: { type: 'draw', n: 2 } },
  carta_hogwarts_1:   { name: 'Hogwarts', type: 'action', cost: 2, text: 'Roba 2 cartes.', onEnter: { type: 'draw', n: 2 } },
  draco_1:            { name: 'Draco Malfoy', type: 'char', cost: 3, attack: 3, health: 3, text: 'En entrar, fa 1 de dany a un enemic.', onEnter: { type: 'damage', n: 1, target: 'enemy' } }, // provisional
  HAGRID_1:           { name: 'Rubeus Hagrid', type: 'char', cost: 5, attack: 3, health: 8, text: 'Guardià.', passive: 'guardian' },
  Harry_Potter_1:     { name: 'Harry Potter', type: 'char', cost: 3, attack: 3, health: 4, text: 'Sobreviu al primer atac sense rebre dany.', passive: 'shield' },
  Harry_Potter_Daurada: { name: 'Harry Potter daurat', type: 'char', cost: 3, attack: 3, health: 4, text: 'Quan ataca, fa 1 de dany addicional.', passive: 'bonusAttack' },
  hermione_1:         { name: 'Hermione Granger', type: 'char', cost: 3, attack: 2, health: 4, text: 'En entrar, roba 1 carta.', onEnter: { type: 'draw', n: 1 } },
  hermione_2:         { name: 'Hermione Granger Healer', type: 'char', cost: 3, attack: 2, health: 4, text: 'En entrar, cura 2 de vida a un aliat.', onEnter: { type: 'heal', n: 2 } },
  minerva_1:          { name: 'Minerva McGonagall', type: 'char', cost: 4, attack: 3, health: 5, text: 'En entrar, retorna un personatge enemic a la mà.', onEnter: { type: 'bounce' } },
  peeves:             { name: 'Peeves', type: 'char', cost: 4, attack: 3, health: 3, text: 'En entrar, fa 1 de dany a tots els personatges enemics.', onEnter: { type: 'damage', n: 1, target: 'allEnemies' } },
  petunia_1:          { name: 'Petúnia Dursley', type: 'char', cost: 2, attack: 1, health: 4, text: 'En entrar, retorna a la mà un enemic amb 2 o menys d\'atac.', onEnter: { type: 'bounce', maxAttack: 2 } },
  RON_weasley_1:      { name: 'Ron Weasley', type: 'char', cost: 3, attack: 3, health: 4, text: 'En entrar, fa 2 de dany a un enemic aleatori.', onEnter: { type: 'damage', n: 2, target: 'randomEnemy' } },
  snape_1:            { name: 'Severus Snape', type: 'char', cost: 4, attack: 3, health: 5, text: 'En entrar, anul·la l\'habilitat d\'un enemic durant un torn.', onEnter: { type: 'silence' } },
};
// Mall predeterminat: 20 cartes, màx. 5 còpies per tipus.
export const DEFAULT_DECK = {
  Albus_Dumbledore_1: 1, carta_hogwarts_1: 2, draco_1: 2, HAGRID_1: 2, Harry_Potter_1: 2, Harry_Potter_Daurada: 1,
  hermione_1: 2, hermione_2: 1, minerva_1: 1, peeves: 1, petunia_1: 2, RON_weasley_1: 2, snape_1: 1,
};
export const expandDeck = (m) => Object.entries(m).flatMap(([id, n]) => Array(n).fill(id));
