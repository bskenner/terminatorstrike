import './style.css';
import { Game } from './game/Game.js';

function showError(msg) {
  const box = document.getElementById('error-box');
  box.textContent = 'Erro ao iniciar o jogo: ' + msg + '\nTente recarregar a página. É necessário um navegador com suporte a WebGL.';
  box.classList.remove('hidden');
}

try {
  const game = new Game(document.getElementById('app'));
  window.__game = game; // útil para depuração no console
} catch (err) {
  console.error(err);
  showError(err && err.message ? err.message : String(err));
}
