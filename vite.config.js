import { defineConfig } from 'vite';
import { rm, readFile, writeFile } from 'node:fs/promises';
import { chrome } from './src/partials/chrome.mjs';

// Kept in the repository, left out of the published site: old release zips, source files of models, and pictures no page uses.
const unpublished = ['downloads', 'licenses/pocket-sync', 'assets/pocket-sync', 'assets/pocket-sync-board.glb', 'assets/figma-artwork-absent.png', 'assets/tau-player-placeholder.png', 'assets/pocket-assembly/pocket-body.glb',
  'assets/pocket-v2/pocket-v2.blend1', 'assets/pocket-v2/pocket-v2.before-native-guide.glb'];
const pages = { main: 'index.html', technical: 'technical.html', meters: 'meters.html', themes: 'themes.html', library: 'library.html', new: 'new.html', themeEditor: 'theme-editor.html', admin: 'admin.html', notFound: '404.html', modelLab: 'model-lab.html' };

export default defineConfig({
  base: './', worker: { format: 'es' },
  build: { assetsDir: 'assets/app', target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: pages } },
  server: { proxy: { '/api': 'http://127.0.0.1:8799' } },
  plugins: [{ name: 'chrome', transformIndexHtml: { order: 'pre', handler: html => chrome(html).replace(/<head>/i, '<head>\n    <script src="./https.js"></script>') } }, { name: 'leave-out', apply: 'build', async closeBundle() { for (const p of unpublished) await rm(new URL('./dist/' + p, import.meta.url), { recursive: true, force: true });
    const f = new URL('./dist/404.html', import.meta.url); await writeFile(f, (await readFile(f, 'utf8')).replace(/(src|href)="\.\//g, '$1="/')); } }],
});
