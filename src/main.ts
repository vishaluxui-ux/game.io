import './ui/style.css';
import { App } from './app';
import { $ } from './ui/dom';

interface Hot { snapshot?: (f: () => unknown) => void; ready?: (f: (data: unknown) => void) => void; data?: unknown }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
function start(data: unknown) {
  try {
    const app = new App(data); $('gear').addEventListener('click', () => app.settings()); hot?.snapshot?.(() => app.snapshot()); void app.start();
  } catch (e) {
    console.error(e); $('cover-text').textContent = 'This browser could not start the 3D view. Turn on hardware acceleration in its settings, or try a recent Chrome.';
  }
}
// Let the first words paint before the street is built.
setTimeout(() => { if (hot?.ready) hot.ready(start); else start(hot?.data ?? {}); }, 30);
