/**
 * 斗地主 - AI Player Logic
 */

const AI = {
  /**
   * AI bidding decision
   * @param {Game} game - game instance
   * @param {number} playerIndex - AI player index
   * @returns {number} bid points (0 = pass, 1-3 = bid)
   */
  decideBid(game, playerIndex) {
    const hand = game.players[playerIndex].hand;
    const score = evaluateHandStrength(hand);

    // If current bid is already 3, can't outbid
    if (game.bidValue >= 3) return 0;

    // Weak hand: pass
    if (score < 40) return 0;

    // Medium hand: bid 1-2
    if (score < 70) return game.bidValue < 2 ? 2 : 0;

    // Strong hand: bid high
    if (score < 90) return game.bidValue < 2 ? 2 : (game.bidValue < 3 ? 3 : 0);

    // Very strong: bid 3
    return game.bidValue < 3 ? 3 : 0;
  },

  /**
   * AI play decision
   * @param {Game} game - game instance
   * @param {number} playerIndex - AI player index
   * @returns {Object|null} { cardIds, combo } or null for pass
   */
  decidePlay(game, playerIndex) {
    const hand = game.players[playerIndex].hand;
    const isNewRound = game.lastPlay === null || game.lastPlayPlayer === playerIndex;

    const validPlays = game.getValidPlays(playerIndex);

    if (validPlays.length === 0) return null; // pass

    if (isNewRound) {
      // When starting a new round, play optimally
      return chooseBestLead(validPlays, hand, game, playerIndex);
    }

    // Must beat current play or pass
    // Choose the smallest play that beats current
    return chooseSmallestBeat(validPlays, hand, game, playerIndex);
  },

  /**
   * AI play decision with delay (returns a Promise)
   */
  decidePlayAsync(game, playerIndex) {
    return new Promise(resolve => {
      setTimeout(() => {
        resolve(this.decidePlay(game, playerIndex));
      }, 800 + Math.random() * 700); // 0.8-1.5s delay
    });
  }
};

/**
 * Evaluate hand strength (0-100)
 */
function evaluateHandStrength(hand) {
  let score = 0;
  const ranks = rankCounts(hand);

  let bombCount = 0;
  let rocketCount = 0;
  let tripleCount = 0;
  let pairCount = 0;
  let highCardCount = 0;

  for (const [rank, count] of Object.entries(ranks)) {
    const r = parseInt(rank);
    if (count === 4) bombCount++;
    if (r === 16 && ranks[17]) rocketCount = 1;
    if (count === 3) tripleCount++;
    if (count === 2) pairCount++;
    if (r >= 14 && count >= 1) highCardCount += count; // A, 2, jokers
  }

  score += bombCount * 25;
  score += rocketCount * 35;
  score += tripleCount * 8;
  score += pairCount * 4;
  score += highCardCount * 3;
  score += hand.length * 1; // more cards = slightly stronger

  // Penalty for many singles
  const singleCount = Object.values(ranks).filter(c => c === 1).length;
  score -= singleCount * 2;

  return Math.min(100, Math.max(0, score));
}

/**
 * Choose the best lead (starting a new round)
 * Strategy: play single cards first to reduce hand, save bombs
 */
function chooseBestLead(validPlays, hand, game, playerIndex) {
  // Priority: singles > pairs > triples > straights > bombs

  // Count cards by type for strategy
  const cardCount = hand.length;

  // If very few cards left, try to finish
  if (cardCount <= 4) {
    // Try to find a winning play
    for (const play of validPlays) {
      if (play.cards.length === cardCount) {
        return { cardIds: play.cards.map(c => c.id), combo: play };
      }
    }
    // Just play the largest valid combo
    if (validPlays.length > 0) {
      const play = validPlays[validPlays.length - 1];
      return { cardIds: play.cards.map(c => c.id), combo: play };
    }
  }

  // Prefer playing singles (except bombs)
  const nonBombPlays = validPlays.filter(p =>
    p.type !== ComboType.BOMB && p.type !== ComboType.ROCKET
  );

  // Sort by combo size (smallest first) then by rank (lowest first)
  nonBombPlays.sort((a, b) => {
    if (a.cards.length !== b.cards.length) return a.cards.length - b.cards.length;
    return a.mainRank - b.mainRank;
  });

  // Try singles first
  const singlePlays = nonBombPlays.filter(p => p.type === ComboType.SINGLE);
  if (singlePlays.length > 0) {
    const play = singlePlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  // Then pairs
  const pairPlays = nonBombPlays.filter(p => p.type === ComboType.PAIR);
  if (pairPlays.length > 0) {
    const play = pairPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  // Then anything else non-bomb
  if (nonBombPlays.length > 0) {
    const play = nonBombPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  // Only bombs left - use smallest bomb
  if (validPlays.length > 0) {
    const play = validPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  return null;
}

/**
 * Choose smallest valid play that beats current
 */
function chooseSmallestBeat(validPlays, hand, game, playerIndex) {
  // Don't use bombs unless necessary
  const nonBombPlays = validPlays.filter(p =>
    p.type !== ComboType.BOMB && p.type !== ComboType.ROCKET
  );

  if (nonBombPlays.length > 0) {
    // Pick the smallest (lowest mainRank, then fewest cards)
    nonBombPlays.sort((a, b) => {
      if (a.mainRank !== b.mainRank) return a.mainRank - b.mainRank;
      return a.cards.length - b.cards.length;
    });
    const play = nonBombPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  // Only bombs can beat - use smallest bomb
  const bombPlays = validPlays.filter(p => p.type === ComboType.BOMB);
  if (bombPlays.length > 0) {
    bombPlays.sort((a, b) => a.mainRank - b.mainRank);
    const play = bombPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  // Rocket as last resort
  const rocketPlays = validPlays.filter(p => p.type === ComboType.ROCKET);
  if (rocketPlays.length > 0) {
    const play = rocketPlays[0];
    return { cardIds: play.cards.map(c => c.id), combo: play };
  }

  return null; // pass
}
