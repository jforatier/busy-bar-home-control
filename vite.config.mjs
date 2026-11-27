// `busy-cli build` hands Vite its own config, and Vite merges this file into it.
// The plugin generates src/sprites.gen.ts (pixel icons, font widths) before the app is bundled,
// so a clean clone builds with `busy-cli build` alone, as the BUSY Apps Catalog does.
import { buildSprites } from './scripts/sprites.mjs';

export default {
  plugins: [{ name: 'sprites', buildStart: buildSprites }],
};
