/**
 * 斗地主 - UI Rendering & Interaction
 */

const UI = {
  game: null,
  selectedCardIds: new Set(),
  isAnimating: false,

  /** Initialize UI with game reference */
  init(game) {
    this.game = game;
    this.selectedCardIds = new Set();
    this.isAnimating = false;
    this._renderAll();
    this._setupButtons();
    this._setupCardDelegation();
  },

  /** Setup event delegation for card clicks (one-time binding) */
  _setupCardDelegation() {
    const container = document.getElementById('cards-0');
    if (!container) return;
    // Remove any existing listener and add fresh one
    container.removeEventListener('click', this._onCardClick);
    this._boundCardClick = (e) => {
      const cardEl = e.target.closest('.card');
      if (!cardEl) return;
      const cardId = cardEl.dataset.cardId;
      if (cardId) this._toggleCard(cardId);
    };
    container.addEventListener('click', this._boundCardClick);
  },

  /** Full re-render */
  _renderAll() {
    const state = this.game.getState();
    this._renderPlayerArea(0, state); // Bottom - Human
    this._renderPlayerArea(1, state); // Left - AI A
    this._renderPlayerArea(2, state); // Right - AI B
    this._renderCenter(state);
    this._renderActionButtons(state);
    this._renderStatusBar(state);
  },

  /** Render a player's area */
  _renderPlayerArea(playerIndex, state) {
    const player = state.players[playerIndex];
    const area = document.getElementById(`player-${playerIndex}`);
    if (!area) return;

    const isCurrent = state.currentPlayerIndex === playerIndex && state.phase === 'playing';

    // Player info bar
    const infoHtml = `
      <div class="player-info ${player.isLandlord ? 'landlord' : ''} ${isCurrent ? 'active' : ''}">
        <span class="player-name">${player.name}</span>
        ${player.isLandlord ? '<span class="badge-landlord">👑地主</span>' : '<span class="badge-farmer">🌾农民</span>'}
        <span class="card-count">${player.handSize}张</span>
      </div>
    `;

    // Cards
    let cardsHtml = '';
    if (playerIndex === 0 && player.hand) {
      // Human player: show actual cards
      cardsHtml = this._renderHumanCards(player.hand, state);
    } else if (playerIndex !== 0) {
      // AI: show card backs
      cardsHtml = this._renderAICards(player.handSize, playerIndex);
    }

    area.innerHTML = `
      <div class="player-area-inner">
        ${infoHtml}
        <div class="cards-container" id="cards-${playerIndex}">
          ${cardsHtml}
        </div>
      </div>
    `;

    // Set up event delegation on the fresh cards container
    if (playerIndex === 0) {
      this._setupCardDelegation();
    }
  },

  /** Render human player's cards */
  _renderHumanCards(hand, state) {
    if (!hand || hand.length === 0) return '<div class="no-cards">手牌已出完 🎉</div>';

    return hand.map(card => {
      const isSelected = this.selectedCardIds.has(card.id);
      return this._renderCardHTML(card, isSelected);
    }).join('');
  },

  /** Render AI cards as card backs */
  _renderAICards(count, playerIndex) {
    if (count === 0) return '<div class="no-cards">手牌已出完 🎉</div>';
    let html = '';
    // Side players show compact stacked backs
    const displayCount = Math.min(count, 8); // show max 8 backs
    for (let i = 0; i < displayCount; i++) {
      html += `<div class="card card-back" style="margin-left: ${i > 0 ? '-1.2rem' : '0'}">🂠</div>`;
    }
    if (count > displayCount) {
      html += `<span class="extra-count">+${count - displayCount}</span>`;
    }
    return html;
  },

  /** Render a single card HTML */
  _renderCardHTML(card, isSelected = false) {
    const cls = [
      'card',
      card.color === 'red' ? 'card-red' : 'card-black',
      isSelected ? 'selected' : ''
    ].filter(Boolean).join(' ');

    return `
      <div class="${cls}" data-card-id="${card.id}" data-rank="${card.rank}">
        <div class="card-rank">${card.displayRank}</div>
        <div class="card-suit">${card.displaySuit}</div>
        <div class="card-rank-small">${card.displayRank}</div>
      </div>
    `;
  },

  /** Render center area (played cards) */
  _renderCenter(state) {
    const lastPlays = state.roundDisplay || [null, null, null];
    for (let i = 0; i < 3; i++) {
      const area = document.getElementById(`played-${i}`);
      if (!area) continue;
      const play = lastPlays[i];
      let html = '';
      if (play) {
        if (play.isPass) {
          html = `<div class="play-label pass">不出</div>`;
        } else {
          html = this._renderPlayedCards(play.cards);
          html += `<div class="play-label">${this._comboName(play.combo)}</div>`;
        }
      }
      area.innerHTML = html;
    }

    // Show landlord cards in center during bidding (face-down)
    if (state.phase === 'bidding' && state.landlordCards && state.landlordCards.length > 0) {
      const hasNoPlays = !lastPlays.some(p => p !== null);
      const center = document.getElementById('played-0');
      if (center && hasNoPlays) {
        center.innerHTML = `
          <div class="landlord-cards-preview">
            <div class="label">🃏 地主牌</div>
            <div class="cards-row">
              ${state.landlordCards.map(() => `
                <div class="card card-back-mini"><span>?</span></div>
              `).join('')}
            </div>
          </div>`;
      }
    }

    // Show landlord reveal cards face-up
    if (state.phase === 'landlord_reveal' && state.landlordRevealCards && state.landlordRevealCards.length > 0) {
      const center = document.getElementById('played-0');
      if (center) {
        center.innerHTML = `
          <div class="landlord-cards-preview reveal">
            <div class="label">👑 地主牌揭晓！地主：${state.players[state.landlordIndex]?.name || ''}</div>
            <div class="cards-row">
              ${state.landlordRevealCards.map(c => this._renderCardHTML(c, false)).join('')}
            </div>
          </div>`;
      }
      // Also show in played-1 and played-2 as empty
      ['played-1', 'played-2'].forEach(id => {
        const a = document.getElementById(id);
        if (a) a.innerHTML = '';
      });
    }
  },

  /** Render played cards in center */
  _renderPlayedCards(cards) {
    return `<div class="played-cards-row">
      ${cards.map(c => this._renderCardHTML(c, false)).join('')}
    </div>`;
  },

  /** Get Chinese name for combo type */
  _comboName(combo) {
    const names = {
      single: '单牌', pair: '对子', triple: '三张',
      triple_one: '三带一', triple_two: '三带二',
      straight: '顺子', consec_pairs: '连对',
      airplane: '飞机', airplane_single: '飞机带单', airplane_pair: '飞机带双',
      bomb: '💣炸弹', rocket: '🚀火箭',
      four_two_single: '四带二', four_two_pair: '四带两对'
    };
    return names[combo.type] || combo.type;
  },

  /** Render action buttons */
  _renderActionButtons(state) {
    const container = document.getElementById('action-buttons');
    if (!container) return;

    if (state.phase === 'bidding') {
      if (state.currentPlayerIndex === 0) {
        const maxBid = state.bidValue;
        if (maxBid >= 3) {
          // Can't outbid 3, only option is pass
          container.innerHTML = `
            <button class="btn btn-pass" data-action="pass-bid">不叫</button>
          `;
        } else {
          container.innerHTML = `
            <button class="btn btn-bid" data-action="bid" data-points="${Math.min(maxBid + 1, 3)}">
              ${maxBid === 0 ? '叫地主' : `${Math.min(maxBid + 1, 3)}分`}
            </button>
            <button class="btn btn-pass" data-action="pass-bid">不叫</button>
          `;
        }
        this._bindBidButtons();
      } else {
        container.innerHTML = '<div class="waiting-text">等待其他玩家叫地主...</div>';
      }
    } else if (state.phase === 'landlord_reveal') {
      container.innerHTML = '<div class="waiting-text">👑 地主牌揭晓中...</div>';
    } else if (state.phase === 'playing') {
      if (state.currentPlayerIndex === 0) {
        // Human's turn
        const isNewRound = state.lastPlay === null || state.lastPlayPlayer === 0;
        container.innerHTML = `
          <button class="btn btn-play" id="btn-play" ${this.selectedCardIds.size === 0 ? 'disabled' : ''}>
            出牌
          </button>
          <button class="btn btn-hint" id="btn-hint">提示</button>
          ${isNewRound ? '' : '<button class="btn btn-pass" id="btn-pass">不出</button>'}
        `;
        this._bindPlayButtons();
      } else {
        container.innerHTML = '<div class="waiting-text">等待其他玩家出牌...</div>';
      }
    } else if (state.phase === 'ended') {
      const humanWon = (state.isLandlordWin && state.players[0].isLandlord) ||
                       (!state.isLandlordWin && !state.players[0].isLandlord);
      container.innerHTML = `
        <div class="game-result ${humanWon ? 'win' : 'lose'}">
          ${humanWon ? '🎉 你赢了！' : '😢 你输了！'}
        </div>
        <button class="btn btn-restart" id="btn-restart">再来一局</button>
      `;
      document.getElementById('btn-restart')?.addEventListener('click', () => {
        this.game.start();
      });
    }
  },

  /** Render status bar */
  _renderStatusBar(state) {
    const bar = document.getElementById('status-bar');
    if (!bar) return;

    let text = '';
    if (state.phase === 'bidding') {
      text = state.bidValue > 0
        ? `当前叫分: ${state.bidValue}分 (${state.players[state.bidPlayer].name})`
        : '叫地主阶段';
    } else if (state.phase === 'landlord_reveal') {
      text = `👑 ${state.players[state.landlordIndex]?.name || ''} 成为地主！`;
    } else if (state.phase === 'playing') {
      const landlordName = state.players[state.landlordIndex]?.name || '';
      text = `👑 地主: ${landlordName} | 轮到: ${state.players[state.currentPlayerIndex].name}`;
    } else if (state.phase === 'ended') {
      text = '游戏结束';
    }

    bar.textContent = text;
  },

  /** Bind card click events */
  _bindCardClicks() {
    const container = document.getElementById('cards-0');
    if (!container) return;

    container.querySelectorAll('.card').forEach(el => {
      el.addEventListener('click', () => {
        const cardId = el.dataset.cardId;
        if (cardId) this._toggleCard(cardId);
      });
    });
  },

  /** Toggle card selection */
  _toggleCard(cardId) {
    if (this.isAnimating) return;

    if (this.selectedCardIds.has(cardId)) {
      this.selectedCardIds.delete(cardId);
    } else {
      this.selectedCardIds.add(cardId);
    }
    this._renderPlayerArea(0, this.game.getState());
    // Re-render buttons so play button enables/disables correctly
    this._renderActionButtons(this.game.getState());
  },

  /** Bind bid buttons */
  _bindBidButtons() {
    document.querySelectorAll('[data-action="bid"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const points = parseInt(btn.dataset.points);
        this.game.bid(0, points);
      });
    });

    document.querySelector('[data-action="pass-bid"]')?.addEventListener('click', () => {
      this.game.bid(0, 0);
    });
  },

  /** Bind play buttons */
  _bindPlayButtons() {
    document.getElementById('btn-play')?.addEventListener('click', () => {
      this._doPlay();
    });

    document.getElementById('btn-hint')?.addEventListener('click', () => {
      this._showHint();
    });

    document.getElementById('btn-pass')?.addEventListener('click', () => {
      this.game.pass(0);
    });
  },

  /** Execute play */
  _doPlay() {
    if (this.isAnimating || this.selectedCardIds.size === 0) return;

    const cardIds = Array.from(this.selectedCardIds);
    const result = this.game.playCards(0, cardIds);

    if (result === null) {
      // Invalid play - flash feedback
      this._flashInvalid();
      return;
    }

    this.selectedCardIds.clear();
  },

  /** Show hint */
  _showHint() {
    const validPlays = this.game.getValidPlays(0);
    if (validPlays.length === 0) {
      this.game.pass(0);
      return;
    }

    // Sort by size and rank
    const sorted = [...validPlays].sort((a, b) => {
      if (a.type === ComboType.BOMB || a.type === ComboType.ROCKET) return 1;
      if (b.type === ComboType.BOMB || b.type === ComboType.ROCKET) return -1;
      if (a.cards.length !== b.cards.length) return a.cards.length - b.cards.length;
      return a.mainRank - b.mainRank;
    });

    this.selectedCardIds = new Set(sorted[0].cards.map(c => c.id));
    this._renderPlayerArea(0, this.game.getState());
  },

  /** Flash invalid play feedback */
  _flashInvalid() {
    const container = document.getElementById('cards-0');
    if (!container) return;
    container.classList.add('shake');
    setTimeout(() => container.classList.remove('shake'), 600);
  },

  /** Setup global buttons */
  _setupButtons() {
    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      this.selectedCardIds.clear();
      this.game.start();
    });
  },

  /**
   * Handle AI turn - called by main loop
   */
  async handleAITurn() {
    const state = this.game.getState();
    if (state.phase !== 'playing' && state.phase !== 'bidding') return;

    const playerIndex = state.currentPlayerIndex;
    if (state.players[playerIndex].isHuman) return;

    if (state.phase === 'bidding') {
      // AI bidding
      await this._delay(600 + Math.random() * 500);
      const bid = AI.decideBid(this.game, playerIndex);
      this.game.bid(playerIndex, bid);
    } else if (state.phase === 'playing') {
      // AI playing
      await this._delay(600 + Math.random() * 800);
      const decision = AI.decidePlay(this.game, playerIndex);
      if (decision) {
        this.game.playCards(playerIndex, decision.cardIds);
      } else {
        this.game.pass(playerIndex);
      }
    }
  },

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  /** Update UI after state change */
  update() {
    this._renderAll();
  }
};
