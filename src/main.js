import './styles/main.css';
import { GameEngine } from './game/gameEngine.js';
import { crazyGamesSdk } from './platform/crazyGamesSdk.js';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    console.error('Game canvas element not found.');
    return;
  }

  // Initialize CrazyGames SDK v3 safely (gracefully no-ops locally or if blocked)
  await crazyGamesSdk.init();
  crazyGamesSdk.loadingStart();

  // Create and start the 3D endless runner engine
  window.__starlightGame = new GameEngine(canvas);

  crazyGamesSdk.loadingStop();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
