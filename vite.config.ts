import { cpSync, mkdirSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { NAME } from './src/name.ts';

// The face detector's files are served from this site, so no camera picture or request goes to a third party for the framing check.
const detector = {
  name: 'detector-files',
  buildStart() {
    mkdirSync('public/vendor', { recursive: true });
    for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/vendor/${f}`);
  },
};
const title = { name: 'title', transformIndexHtml: (html: string) => html.replaceAll('%NAME%', NAME) };

export default defineConfig({ plugins: [react(), detector, title] });
