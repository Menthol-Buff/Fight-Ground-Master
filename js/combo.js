/**
 * 斗地主 - Card Combination Detection & Comparison
 */

// Combo types
const ComboType = {
  SINGLE:         'single',          // 单牌
  PAIR:           'pair',            // 对子
  TRIPLE:         'triple',          // 三张
  TRIPLE_ONE:     'triple_one',      // 三带一
  TRIPLE_TWO:     'triple_two',      // 三带二
  STRAIGHT:       'straight',        // 顺子 (5+)
  CONSEC_PAIRS:   'consec_pairs',    // 连对 (3+ pairs)
  AIRPLANE:       'airplane',        // 飞机不带
  AIRPLANE_SINGLE:'airplane_single', // 飞机带单
  AIRPLANE_PAIR:  'airplane_pair',   // 飞机带双
  BOMB:           'bomb',            // 炸弹
  ROCKET:         'rocket',          // 火箭 (王炸)
  FOUR_TWO_SINGLE:'four_two_single', // 四带二单
  FOUR_TWO_PAIR:  'four_two_pair'    // 四带两对
};

/** Try to detect and validate a card combination */
function detectCombo(cards) {
  if (!cards || cards.length === 0) return null;
  const n = cards.length;
  const ranks = rankCounts(cards);

  const singles = [];  // ranks with count 1
  const pairs = [];    // ranks with count 2
  const triples = [];  // ranks with count 3
  const quads = [];    // ranks with count 4

  for (const [rank, count] of Object.entries(ranks)) {
    const r = parseInt(rank);
    if (count === 1) singles.push(r);
    else if (count === 2) pairs.push(r);
    else if (count === 3) triples.push(r);
    else if (count === 4) quads.push(r);
    else return null; // invalid: 5+ same rank shouldn't exist
  }

  // Sort each array ascending
  const sortAsc = arr => arr.sort((a, b) => a - b);

  // Rocket (王炸): exactly small joker + big joker
  if (n === 2 && ranks[16] === 1 && ranks[17] === 1) {
    return { type: ComboType.ROCKET, mainRank: 17, cards };
  }

  // Single
  if (n === 1) {
    return { type: ComboType.SINGLE, mainRank: cards[0].rank, cards };
  }

  // Pair
  if (n === 2 && pairs.length === 1) {
    return { type: ComboType.PAIR, mainRank: pairs[0], cards };
  }

  // Triple
  if (n === 3 && triples.length === 1 && singles.length === 0 && pairs.length === 0) {
    return { type: ComboType.TRIPLE, mainRank: triples[0], cards };
  }

  // Triple + 1
  if (n === 4 && triples.length === 1 && singles.length === 1 && pairs.length === 0) {
    return { type: ComboType.TRIPLE_ONE, mainRank: triples[0], cards };
  }

  // Triple + 2 (pair)
  if (n === 5 && triples.length === 1 && pairs.length === 1 && singles.length === 0) {
    return { type: ComboType.TRIPLE_TWO, mainRank: triples[0], cards };
  }

  // Bomb (4 of a kind)
  if (n === 4 && quads.length === 1 && singles.length === 0 && pairs.length === 0) {
    return { type: ComboType.BOMB, mainRank: quads[0], cards };
  }

  // Four + 2 singles
  if (n === 6 && quads.length === 1 && singles.length === 2 && pairs.length === 0 && triples.length === 0) {
    return { type: ComboType.FOUR_TWO_SINGLE, mainRank: quads[0], cards };
  }

  // Four + 2 pairs
  if (n === 8 && quads.length === 1 && pairs.length === 2 && singles.length === 0 && triples.length === 0) {
    return { type: ComboType.FOUR_TWO_PAIR, mainRank: quads[0], cards };
  }

  // Straight (顺子): 5+ consecutive singles, ranks 3-14 only (no 2, no jokers)
  if (n >= 5 && singles.length === n &&
      triples.length === 0 && pairs.length === 0 && quads.length === 0) {
    sortAsc(singles);
    if (isConsecutive(singles) && singles[singles.length - 1] <= 14) {
      return { type: ComboType.STRAIGHT, mainRank: singles[singles.length - 1], cards, length: n };
    }
  }

  // Consecutive pairs (连对): 3+ consecutive pairs, ranks 3-14 only
  if (n >= 6 && n % 2 === 0 && pairs.length === n / 2 &&
      singles.length === 0 && triples.length === 0 && quads.length === 0) {
    sortAsc(pairs);
    if (pairs.length >= 3 && isConsecutive(pairs) && pairs[pairs.length - 1] <= 14) {
      return { type: ComboType.CONSEC_PAIRS, mainRank: pairs[pairs.length - 1], cards, length: pairs.length };
    }
  }

  // Airplane (飞机): 2+ consecutive triples
  if (triples.length >= 2) {
    sortAsc(triples);
    const airplaneLen = longestConsecutive(triples);
    if (airplaneLen >= 2 && airplaneLen === triples.length && triples[airplaneLen - 1] <= 14) {
      // Airplane without wings
      const pureTripleCards = airplaneLen * 3;
      if (n === pureTripleCards && singles.length === 0 && pairs.length === 0 && quads.length === 0) {
        return { type: ComboType.AIRPLANE, mainRank: triples[airplaneLen - 1], cards, length: airplaneLen };
      }

      // Airplane + singles
      const remaining = n - pureTripleCards;
      if (remaining === airplaneLen && singles.length + pairs.length * 2 === remaining) {
        // All non-triple cards must be singles (pairs count as 2 singles for this check)
        // Actually airplane+single: each wing is a SINGLE card, pairs are not allowed
        // Let me check: the remaining cards should be airplaneLen distinct singles
        if (singles.length === airplaneLen && pairs.length === 0) {
          return { type: ComboType.AIRPLANE_SINGLE, mainRank: triples[airplaneLen - 1], cards, length: airplaneLen };
        }
      }

      // Airplane + pairs
      if (remaining === airplaneLen * 2 && pairs.length === airplaneLen && singles.length === 0) {
        return { type: ComboType.AIRPLANE_PAIR, mainRank: triples[airplaneLen - 1], cards, length: airplaneLen };
      }
    }

    // Also check: the consecutive triples might be a subset (with wings from other cards)
    // Try all possible consecutive subsequences
    for (let start = 0; start <= triples.length - 2; start++) {
      for (let end = start + 2; end <= triples.length; end++) {
        const subTriples = triples.slice(start, end);
        if (!isConsecutive(subTriples) || subTriples[subTriples.length - 1] > 14) continue;
        const k = subTriples.length;
        const pureTripleCards = k * 3;
        const remaining = n - pureTripleCards;
        if (remaining < 0) continue;

        // Remove these triple ranks from consideration for wings
        const tripleRankSet = new Set(subTriples);
        const otherRanks = Object.entries(ranks)
          .filter(([r, _]) => !tripleRankSet.has(parseInt(r)))
          .reduce((acc, [r, c]) => { acc[r] = c; return acc; }, {});

        const otherSingles = [];
        const otherPairs = [];
        for (const [r, c] of Object.entries(otherRanks)) {
          if (c === 1) otherSingles.push(parseInt(r));
          else if (c === 2) otherPairs.push(parseInt(r));
        }

        if (remaining === 0 && otherSingles.length === 0 && otherPairs.length === 0) {
          return { type: ComboType.AIRPLANE, mainRank: subTriples[k - 1], cards, length: k };
        }
        if (remaining === k && otherSingles.length === k && otherPairs.length === 0) {
          return { type: ComboType.AIRPLANE_SINGLE, mainRank: subTriples[k - 1], cards, length: k };
        }
        if (remaining === k * 2 && otherPairs.length === k && otherSingles.length === 0) {
          return { type: ComboType.AIRPLANE_PAIR, mainRank: subTriples[k - 1], cards, length: k };
        }
      }
    }
  }

  return null;
}

/** Check if sorted array elements are consecutive */
function isConsecutive(arr) {
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] !== arr[i - 1] + 1) return false;
  }
  return true;
}

/** Find length of longest consecutive sequence starting at index 0 */
function longestConsecutive(arr) {
  if (arr.length === 0) return 0;
  let len = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === arr[i - 1] + 1) len++;
    else break;
  }
  return len;
}

/**
 * Check if 'play' combo can beat 'current' combo.
 * Returns true if play is valid and beats current.
 * If current is null, any valid combo is accepted.
 */
function canBeat(playCombo, currentCombo) {
  if (!currentCombo) return true;

  // Rocket beats everything
  if (playCombo.type === ComboType.ROCKET) return true;

  // Bomb beats non-bomb, non-rocket
  if (playCombo.type === ComboType.BOMB) {
    if (currentCombo.type === ComboType.ROCKET) return false;
    if (currentCombo.type === ComboType.BOMB) {
      return playCombo.mainRank > currentCombo.mainRank;
    }
    return true;
  }

  // Same type and same length required
  if (playCombo.type !== currentCombo.type) return false;

  // For length-sensitive types
  if (playCombo.length !== undefined && currentCombo.length !== undefined) {
    if (playCombo.length !== currentCombo.length) return false;
  }

  return playCombo.mainRank > currentCombo.mainRank;
}

/**
 * Get all card IDs in a combo (for removing from hand)
 */
function getCardIds(combo) {
  return combo.cards.map(c => c.id);
}

/**
 * Find a card in hand by ID
 */
function findCardById(hand, id) {
  return hand.find(c => c.id === id);
}

/**
 * Remove cards by IDs from hand, returns new hand
 */
function removeCardsById(hand, ids) {
  const idSet = new Set(ids);
  return hand.filter(c => !idSet.has(c.id));
}
