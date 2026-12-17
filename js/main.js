/* Island Survival: 100 Days — entry point */
window.addEventListener('DOMContentLoaded', () => {
  const game = new GameManager();
  window.game = game; // exposed for debugging & automated tests
  game.boot();
});
