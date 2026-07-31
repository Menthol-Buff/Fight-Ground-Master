/**
 * 斗地主 - Card Model
 * 54-card deck: 52 standard + 2 jokers
 */

const SUITS = ['spade', 'heart', 'club', 'diamond'];
const SUIT_SYMBOLS = { spade: '♠', heart: '♡', club: '♣', diamond: '♢' };
const SUIT_COLORS = { spade: 'black', heart: 'red', club: 'black', diamond: 'red' };

// Rank display names (game value → display)
const RANK_NAMES = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2',
  16: '小', 17: '大'  // 小王, 大王
};

// Joker rank names (for display)
const JOKER_NAMES = { 16: '小王', 17: '大王' };

/**
 * Card object: { id, suit, rank, value }
 * - suit: 'spade'|'heart'|'club'|'diamond'|'joker'
 * - rank: 3-17 (3=3, ..., 14=A, 15=2, 16=小王, 17=大王)
 * - value: same as rank (game comparison value)
 */
class Card {
  constructor(suit, rank) {
    this.suit = suit;   // 'joker' for jokers
    this.rank = rank;   // 3-17
    this.value = rank;  // comparison value
    this.id = `${suit}_${rank}`;
  }

  get isJoker() { return this.suit === 'joker'; }
  get isRed() { return SUIT_COLORS[this.suit] === 'red' || this.rank === 17; }

  get displayRank() {
    if (this.rank >= 16) return JOKER_NAMES[this.rank];
    return RANK_NAMES[this.rank];
  }

  get displaySuit() {
    if (this.isJoker) return this.rank === 16 ? '🃏' : '🂿';
    return SUIT_SYMBOLS[this.suit];
  }

  get color() {
    if (this.rank === 17) return 'red';
    if (this.rank === 16) return 'black';
    return SUIT_COLORS[this.suit];
  }

  toString() {
    return `${this.displaySuit}${this.displayRank}`;
  }
}

/** Create a full 54-card deck */
function createDeck() {
  const deck = [];
  // Standard 52 cards
  for (const suit of SUITS) {
    for (let rank = 3; rank <= 15; rank++) {
      deck.push(new Card(suit, rank));
    }
  }
  // Jokers
  deck.push(new Card('joker', 16)); // 小王
  deck.push(new Card('joker', 17)); // 大王
  return deck;
}

/** Fisher-Yates shuffle */
function shuffleDeck(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Sort cards by rank descending, then suit */
function sortCards(cards, desc = true) {
  return [...cards].sort((a, b) => {
    if (a.rank !== b.rank) return desc ? b.rank - a.rank : a.rank - b.rank;
    return desc ? b.suit.localeCompare(a.suit) : a.suit.localeCompare(b.suit);
  });
}

/** Deal: 3 players get 17 cards each, 3 landlord cards remain */
function dealCards(deck) {
  return {
    player0: deck.slice(0, 17),
    player1: deck.slice(17, 34),
    player2: deck.slice(34, 51),
    landlordCards: deck.slice(51, 54)
  };
}

/** Group cards by rank, returns Map<rank, Card[]> */
function groupByRank(cards) {
  const map = new Map();
  for (const card of cards) {
    if (!map.has(card.rank)) map.set(card.rank, []);
    map.get(card.rank).push(card);
  }
  return map;
}

/** Get count of cards at each rank */
function rankCounts(cards) {
  const map = groupByRank(cards);
  const counts = {};
  for (const [rank, group] of map) {
    counts[rank] = group.length;
  }
  return counts;
}
