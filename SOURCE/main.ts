import '../UI/styles.css';
import { GameEngine } from './core/gameEngine';
import { GameUI } from './ui/gameUI';

const canvas = document.getElementById('solaris-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const engine = new GameEngine(canvas);
new GameUI(uiRoot, engine);
