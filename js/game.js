/**
 * 斗地主 - Game State & Logic
 */

const GamePhase = {
  BIDDING: 'bidding',     // 叫地主阶段
  PLAYING: 'playing',     // 出牌阶段
  ENDED:    'ended'       // 游戏结束
};

class Game {
  constructor() {
    this.players = [
      { name: '你',     hand: [], isLandlord: false, isHuman: true  },
      { name: '电脑A',  hand: [], isLandlord: false, isHuman: false },
      { name: '电脑B',  hand: [], isLandlord: false, isHuman: false }
    ];
    this.landlordCards = [];       // 3张地主牌
    this.landlordIndex = -1;      // 地主玩家索引
    this.currentPlayerIndex = 0;  // 当前出牌玩家
    this.lastPlay = null;         // 上一手出的牌 combo
    this.lastPlayPlayer = -1;     // 上一手出牌的玩家
    this.passCount = 0;           // 连续过牌次数
    this.phase = GamePhase.BIDDING;
    this.bidRound = 0;            // 叫地主轮次 (0-2)
    this.bidValue = 0;            // 当前叫分
    this.bidPlayer = -1;          // 当前叫分最高的玩家
    this.landlordRevealCards = []; // 揭示中的地主牌
    this.roundHistory = [];       // 出牌历史 [{player, combo}]
    this.roundDisplay = [null, null, null]; // Current round display per player [{cards, combo, isPass}]
    this.onStateChange = null;    // 状态变化回调
  }

  /** Start a new game */
  start() {
    const deck = shuffleDeck(createDeck());
    const dealt = dealCards(deck);

    this.players[0].hand = sortCards(dealt.player0, true); // human: descending (big to small)
    this.players[1].hand = sortCards(dealt.player1);
    this.players[2].hand = sortCards(dealt.player2);
    this.landlordCards = dealt.landlordCards;
    this.landlordIndex = -1;
    this.currentPlayerIndex = Math.floor(Math.random() * 3); // Random starting player
    this.lastPlay = null;
    this.lastPlayPlayer = -1;
    this.passCount = 0;
    this.phase = GamePhase.BIDDING;
    this.bidRound = 0;
    this.bidValue = 0;
    this.bidPlayer = -1;
    this.landlordRevealCards = [];
    this.roundHistory = [];
    this.roundDisplay = [null, null, null];

    // Reset player states
    this.players.forEach(p => { p.isLandlord = false; });

    this._notify();
  }

  /** Get current player */
  get currentPlayer() {
    return this.players[this.currentPlayerIndex];
  }

  /** Get landlord player */
  get landlord() {
    return this.landlordIndex >= 0 ? this.players[this.landlordIndex] : null;
  }

  /** Check if game is over */
  checkGameOver() {
    for (let i = 0; i < 3; i++) {
      if (this.players[i].hand.length === 0) {
        this.phase = GamePhase.ENDED;
        const isLandlordWin = this.players[i].isLandlord;
        this.winner = i;
        this.isLandlordWin = isLandlordWin;
        this._notify();
        return true;
      }
    }
    return false;
  }

  /** Bidding: player bids or passes */
  bid(playerIndex, bidPoints) {
    if (this.phase !== GamePhase.BIDDING) return false;
    if (playerIndex !== this.currentPlayerIndex) return false;

    // bidPoints: 0 = pass, 1-3 = bid
    if (bidPoints > this.bidValue) {
      this.bidValue = bidPoints;
      this.bidPlayer = playerIndex;
    }

    this.bidRound++;

    // After 3 rounds of bidding
    if (this.bidRound >= 3) {
      this._finalizeBidding();
    } else {
      this.currentPlayerIndex = (this.currentPlayerIndex + 2) % 3; // counter-clockwise
    }

    this._notify();
    return true;
  }

  /** Finalize bidding and set landlord */
  _finalizeBidding() {
    if (this.bidPlayer < 0) {
      this.landlordIndex = 0;
    } else {
      this.landlordIndex = this.bidPlayer;
    }

    this.players[this.landlordIndex].isLandlord = true;
    this.landlordRevealCards = [...this.landlordCards];

    // Show landlord cards first, then merge after delay
    this.phase = 'landlord_reveal';
    this._notify();

    setTimeout(() => {
      // Merge landlord cards into hand
      this.players[this.landlordIndex].hand = sortCards(
        [...this.players[this.landlordIndex].hand, ...this.landlordCards]
      );
      this.landlordRevealCards = [];
      this.currentPlayerIndex = this.landlordIndex;
      this.phase = GamePhase.PLAYING;
      this.lastPlay = null;
      this.lastPlayPlayer = -1;
      this.passCount = 0;
      this._notify();
    }, 2000);
  }

  /** Play cards from a player's hand */
  playCards(playerIndex, cardIds) {
    if (this.phase !== GamePhase.PLAYING) return null;
    if (playerIndex !== this.currentPlayerIndex) return null;

    const player = this.players[playerIndex];
    const cards = cardIds.map(id => findCardById(player.hand, id)).filter(Boolean);

    if (cards.length !== cardIds.length) return null; // some cards not found

    const combo = detectCombo(cards);
    if (!combo) return null; // invalid combo

    // Check if this is a pass or a new round
    const isNewRound = this.lastPlay === null || this.lastPlayPlayer === playerIndex;

    if (!isNewRound && !canBeat(combo, this.lastPlay)) {
      return null; // can't beat current play
    }

    // Remove cards from hand
    player.hand = removeCardsById(player.hand, cardIds);

    // Update game state
    this.lastPlay = combo;
    this.lastPlayPlayer = playerIndex;
    this.passCount = 0;
    this.roundHistory.push({ player: playerIndex, combo, cardIds });
    this.roundDisplay = [null, null, null];
    this.roundDisplay[playerIndex] = { cards: combo.cards, combo, isPass: false };

    // Check win
    if (this.checkGameOver()) return combo;

    // Next player (counter-clockwise)
    this.currentPlayerIndex = (this.currentPlayerIndex + 2) % 3;

    this._notify();
    return combo;
  }

  /** Player passes */
  pass(playerIndex) {
    if (this.phase !== GamePhase.PLAYING) return false;
    if (playerIndex !== this.currentPlayerIndex) return false;

    // Can't pass on a new round (must play something)
    if (this.lastPlay === null || this.lastPlayPlayer === playerIndex) return false;

    this.passCount++;
    this.roundHistory.push({ player: playerIndex, combo: null, cardIds: [] });
    this.roundDisplay[playerIndex] = { isPass: true };

    // If 2 consecutive passes, start new round
    if (this.passCount >= 2) {
      this.lastPlay = null;
      this.lastPlayPlayer = -1;
      this.passCount = 0;
      this.roundDisplay = [null, null, null];
      // The player who played last starts the new round
      // Find the last player who actually played
      for (let i = this.roundHistory.length - 1; i >= 0; i--) {
        if (this.roundHistory[i].combo) {
          this.currentPlayerIndex = this.roundHistory[i].player;
          break;
        }
      }
    } else {
      this.currentPlayerIndex = (this.currentPlayerIndex + 2) % 3; // counter-clockwise
    }

    this._notify();
    return true;
  }

  /** Get all valid plays from a hand (for AI / hints) */
  getValidPlays(playerIndex) {
    const hand = this.players[playerIndex].hand;
    const isNewRound = this.lastPlay === null || this.lastPlayPlayer === playerIndex;

    const plays = findAllCombos(hand);

    if (isNewRound) return plays;

    // Filter to only plays that can beat the current play
    return plays.filter(combo => canBeat(combo, this.lastPlay));
  }

  /** Notify state change */
  _notify() {
    if (this.onStateChange) {
      this.onStateChange(this.getState());
    }
  }

  /** Get serializable game state */
  getState() {
    return {
      phase: this.phase,
      currentPlayerIndex: this.currentPlayerIndex,
      players: this.players.map((p, i) => ({
        index: i,
        name: p.name,
        handSize: p.hand.length,
        hand: p.isHuman ? sortCards(p.hand, true) : [...p.hand], // human: descending
        isLandlord: p.isLandlord,
        isHuman: p.isHuman
      })),
      landlordCards: this.landlordCards,
      landlordIndex: this.landlordIndex,
      lastPlay: this.lastPlay,
      lastPlayPlayer: this.lastPlayPlayer,
      bidValue: this.bidValue,
      bidPlayer: this.bidPlayer,
      bidRound: this.bidRound,
      winner: this.winner,
      isLandlordWin: this.isLandlordWin,
      roundDisplay: this.roundDisplay,
      landlordRevealCards: this.landlordRevealCards
    };
  }
}

/**
 * Find all possible card combinations in a hand.
 * Used for AI and hint system.
 */
function findAllCombos(hand) {
  const combos = [];
  const ranks = rankCounts(hand);
  const rankGroups = groupByRank(hand);

  const singles = [];
  const pairs = [];
  const triples = [];
  const quads = [];

  for (const [rank, count] of Object.entries(ranks)) {
    const r = parseInt(rank);
    const cards = rankGroups.get(r);
    if (count >= 1) singles.push({ rank: r, cards: cards.slice(0, 1) });
    if (count >= 2) pairs.push({ rank: r, cards: cards.slice(0, 2) });
    if (count >= 3) triples.push({ rank: r, cards: cards.slice(0, 3) });
    if (count >= 4) quads.push({ rank: r, cards: cards.slice(0, 4) });
  }

  // Singles
  for (const s of singles) {
    combos.push({ type: ComboType.SINGLE, mainRank: s.rank, cards: s.cards });
    // Don't add jokers to normal singles list for straight/other combos
  }

  // Pairs
  for (const p of pairs) {
    combos.push({ type: ComboType.PAIR, mainRank: p.rank, cards: p.cards });
  }

  // Triples
  for (const t of triples) {
    combos.push({ type: ComboType.TRIPLE, mainRank: t.rank, cards: t.cards });

    // Triple + 1
    const otherSingles = singles.filter(s => s.rank !== t.rank);
    for (const s of otherSingles) {
      combos.push({
        type: ComboType.TRIPLE_ONE, mainRank: t.rank,
        cards: [...t.cards, ...s.cards]
      });
    }

    // Triple + 2 (pair)
    const otherPairs = pairs.filter(p => p.rank !== t.rank);
    for (const p of otherPairs) {
      combos.push({
        type: ComboType.TRIPLE_TWO, mainRank: t.rank,
        cards: [...t.cards, ...p.cards]
      });
    }
  }

  // Bombs & Four-with
  for (const q of quads) {
    combos.push({ type: ComboType.BOMB, mainRank: q.rank, cards: q.cards });

    // Four + 2 singles
    const otherSingles = singles.filter(s => s.rank !== q.rank);
    for (let i = 0; i < otherSingles.length; i++) {
      for (let j = i + 1; j < otherSingles.length; j++) {
        combos.push({
          type: ComboType.FOUR_TWO_SINGLE, mainRank: q.rank,
          cards: [...q.cards, ...otherSingles[i].cards, ...otherSingles[j].cards]
        });
      }
    }

    // Four + 2 pairs
    const otherPairs = pairs.filter(p => p.rank !== q.rank);
    for (let i = 0; i < otherPairs.length; i++) {
      for (let j = i + 1; j < otherPairs.length; j++) {
        combos.push({
          type: ComboType.FOUR_TWO_PAIR, mainRank: q.rank,
          cards: [...q.cards, ...otherPairs[i].cards, ...otherPairs[j].cards]
        });
      }
    }
  }

  // Straights (5+)
  for (let start = 3; start <= 10; start++) {
    for (let len = 5; len <= 12; len++) {
      const end = start + len - 1;
      if (end > 14) break; // A is max for straights
      const straightCards = [];
      let valid = true;
      for (let r = start; r <= end; r++) {
        const group = rankGroups.get(r);
        if (!group || group.length < 1) { valid = false; break; }
        straightCards.push(group[0]);
      }
      if (valid) {
        combos.push({
          type: ComboType.STRAIGHT, mainRank: end,
          cards: straightCards, length: len
        });
      }
    }
  }

  // Consecutive pairs (3+)
  for (let start = 3; start <= 12; start++) {
    for (let len = 3; len <= 10; len++) {
      const end = start + len - 1;
      if (end > 14) break;
      const pairCards = [];
      let valid = true;
      for (let r = start; r <= end; r++) {
        const group = rankGroups.get(r);
        if (!group || group.length < 2) { valid = false; break; }
        pairCards.push(group[0], group[1]);
      }
      if (valid) {
        combos.push({
          type: ComboType.CONSEC_PAIRS, mainRank: end,
          cards: pairCards, length: len
        });
      }
    }
  }

  // Airplanes
  const triRanks = triples.map(t => t.rank).sort((a, b) => a - b);
  for (let start = 0; start < triRanks.length; start++) {
    for (let len = 2; len <= triRanks.length - start; len++) {
      const subRanks = triRanks.slice(start, start + len);
      if (subRanks[len - 1] > 14) continue;
      if (!isConsecutiveCheck(subRanks)) continue;

      const tripleCards = subRanks.flatMap(r => {
        const g = rankGroups.get(r);
        return g.slice(0, 3);
      });
      const tripleRankSet = new Set(subRanks);

      // Airplane without wings
      combos.push({
        type: ComboType.AIRPLANE, mainRank: subRanks[len - 1],
        cards: tripleCards, length: len
      });

      // Airplane + singles
      const availSingles = singles.filter(s => !tripleRankSet.has(s.rank));
      if (availSingles.length >= len) {
        // Generate combinations of singles (simplified: just pick first len)
        const wingSingles = availSingles.slice(0, len);
        combos.push({
          type: ComboType.AIRPLANE_SINGLE, mainRank: subRanks[len - 1],
          cards: [...tripleCards, ...wingSingles.flatMap(s => s.cards)],
          length: len
        });
      }

      // Airplane + pairs
      const availPairs = pairs.filter(p => !tripleRankSet.has(p.rank));
      if (availPairs.length >= len) {
        const wingPairs = availPairs.slice(0, len);
        combos.push({
          type: ComboType.AIRPLANE_PAIR, mainRank: subRanks[len - 1],
          cards: [...tripleCards, ...wingPairs.flatMap(p => p.cards)],
          length: len
        });
      }
    }
  }

  // Rocket
  if (ranks[16] && ranks[17]) {
    const rocket = [rankGroups.get(16)[0], rankGroups.get(17)[0]];
    combos.push({ type: ComboType.ROCKET, mainRank: 17, cards: rocket });
  }

  // Deduplicate by card IDs
  const seen = new Set();
  return combos.filter(c => {
    const key = c.cards.map(card => card.id).sort().join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isConsecutiveCheck(arr) {
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] !== arr[i - 1] + 1) return false;
  }
  return true;
}
