/**
 * 斗地主 - Main Entry Point
 */

let game;

document.addEventListener('DOMContentLoaded', () => {
  game = new Game();

  // Wire up state change callback
  game.onStateChange = async (state) => {
    UI.update();

    // If it's an AI's turn, handle it (skip during landlord reveal)
    if (state.phase !== 'landlord_reveal' && state.phase !== 'ended' &&
        !state.players[state.currentPlayerIndex].isHuman) {
      await UI.handleAITurn();
    }
  };

  // Initialize UI
  UI.init(game);

  // Start the first game
  game.start();
});
