import "./style.css";
import { Game } from "./game";
import { preloadModels } from "./render/models";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const overlay = document.querySelector<HTMLElement>("#overlay");
const hud = document.querySelector<HTMLElement>("#hud");
if (!canvas || !overlay || !hud) throw new Error("Missing app roots");
const gameCanvas = canvas;
const overlayRoot = overlay;
const hudRoot = hud;

async function boot(): Promise<void> {
  await preloadModels();
  new Game(gameCanvas, overlayRoot, hudRoot);
  document.querySelector("#poster")?.remove();
}

void boot();
