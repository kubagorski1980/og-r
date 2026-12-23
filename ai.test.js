// Uruchom w katalogu z ai.js poleceniem node --test ai.test.js (Node.js 18+).
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { choose, legalOf, _roundCost } = require('./ai.js');

const card = (r, s) => ({ r, s });

// null oznacza gracza, który odpadł we wcześniejszym rozdaniu.
function cost(points, cards, me = 0, limit = 21) {
  const players = points.map((points, p) => ({ points, out: cards[p] === null }));
  const fin = cards.map((c, p) => ({ p, c })).filter(t => !players[t.p].out);
  return _roundCost({ players, me, limit }, fin);
}

const sevens = [card(7, '♥'), card(7, '♦')];
const normalWin = () => cost([0, 20], [card(3, '♦'), card(5, '♣')]);
const normalLoss = () => cost([20, 0], [card(5, '♣'), card(3, '♦')]);

test('choose wybiera wygraną 22 do 24 zamiast dalszej gry przy 17 do 19', () => {
  // Stałe ziarno daje rywalowi 7♦ i 2♠. W tej próbce odpowiada równą rangą.
  // Po zagraniu 2♦ obaj zostają z siódemkami, po zagraniu 7♥ z dwójkami.
  let seed = 787;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const S = {
    hand: [card(2, '♦'), card(7, '♥')], me: 0, trick: [], order: [0, 1],
    pos: 0, trickNo: 5, handN: 6, limit: 21, cons: {},
    players: [15, 17].map(points => ({ points, handSize: 2, out: false })),
    played: [card(8, '♠'), card(9, '♠'), card(10, '♣'), card(11, '♠'),
             card(12, '♠'), card(13, '♠'), card(14, '♠'), card(14, '♣')]
  };
  const before = JSON.stringify(S);
  assert.equal(legalOf(S.hand, S.trick).length, 2);
  assert.strictEqual(choose(S, { samples: 1, rnd }), S.hand[0]);
  assert.equal(JSON.stringify(S), before);
});

test('22 do 24 to pełna wygrana, 24 do 22 to odpadnięcie', () => {
  assert.ok(normalWin() < 0 && normalLoss() > 0);
  assert.equal(cost([15, 17], sevens), normalWin());
  assert.equal(cost([15, 17], sevens, 1), normalLoss());
});

test('22 do 22 to dogrywka bez kary za odpadnięcie', () => {
  assert.equal(cost([15, 15], sevens), 0);
  assert.equal(cost([15, 15], sevens, 1), 0);
});

test('przy 22, 24, 22 grają dalej tylko gracze z minimum', () => {
  const cards = [...sevens, card(7, '♠')];
  const points = [15, 17, 15];
  assert.deepEqual([0, 1, 2].map(p => cost(points, cards, p)), [0, normalLoss(), 0]);
});

test('gracz wyeliminowany wcześniej nie wraca po remisie ani po wygranej', () => {
  const cards = [null, ...sevens];
  assert.equal(cost([21, 15, 17], cards, 1), normalWin());
  assert.equal(cost([21, 15, 15], cards, 2), 0);
});

test('w dogrywce odpada wyłącznie przegrany rozdania, nawet gdy wszyscy mają już 22', () => {
  const cards = [card(8, '♣'), card(4, '♠')];
  assert.equal(cost([22, 22], cards), normalLoss());
  assert.equal(cost([22, 22], cards, 1), normalWin());
  assert.equal(cost([22, 22], sevens), 0);
  // Po odpadnięciu jednego z trzech graczy dwóch pozostałych gra dalej.
  const three = [...cards, card(3, '♥')];
  assert.equal(cost([22, 22, 22], three, 0), normalLoss());
  assert.equal(cost([22, 22, 22], three, 1), -8 * 0.5);
});

test('osiągnięcie dokładnie 21 eliminuje, gdy ktoś nadal gra', () => {
  const cards = [card(7, '♣'), card(4, '♠'), card(5, '♥')];
  assert.equal(cost([14, 4, 3], cards), normalLoss());
  assert.equal(cost([13, 4, 3], cards), 7);
  assert.equal(cost([13, 4, 3], cards, 0, 20), normalLoss());
  assert.equal(cost([15, 17, 4], [...sevens, card(4, '♣')]), normalLoss());
});

test('2♣ w finale podwaja karę każdej najwyższej karty, zwykła dwójka jej nie zmienia', () => {
  const points = [0, 0, 0];
  const doubled = [...sevens, card(2, '♣')];
  const single = [...sevens, card(2, '♠')];
  assert.equal(cost([0, 0], [sevens[0], card(2, '♣')]), 14);
  assert.equal(cost([0, 0], [sevens[0], card(2, '♠')]), 7);
  // Przy dwóch przegranych bilans uwzględnia też punkty rywala z wagą 0,15.
  for (const p of [0, 1]) {
    assert.equal(cost(points, doubled, p), 14 - 14 * 0.15);
    assert.equal(cost(points, single, p), 7 - 7 * 0.15);
  }
  assert.equal(cost(points, doubled, 2), -2 * 14 * 0.15);
  assert.equal(cost([7, 7, 0], doubled, 0), normalLoss());
  assert.equal(cost([7, 7, 0], doubled, 2), normalWin());
});

test('gdy wszyscy mają dwójki, 2♣ daje każdemu 4 pkt przed porównaniem sum', () => {
  const cards = [card(2, '♣'), card(2, '♦')];
  assert.equal(cost([18, 20], cards), normalWin());
  assert.equal(cost([18, 20], cards, 1), normalLoss());
  assert.equal(cost([18, 18], cards), 0);
  assert.equal(cost([18, 18], [card(2, '♠'), card(2, '♦')]), 2 - 2 * (0.15 + 0.35 * (18 / 21)));
});

test('wygrana jest lepsza od maksymalnej korzyści punktowej w trwającej grze', () => {
  const cards = [card(2, '♣'), card(3, '♥'), ...['♣', '♦', '♥', '♠'].map(s => card(14, s))];
  const gain = cost([0, 0, 20, 20, 20, 20], cards);
  assert.ok(normalWin() < gain && gain < 0);
});
