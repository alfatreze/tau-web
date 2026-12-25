// The one header, footer and section bar of the site. vite.config.js puts them where a page says <!-- header:meters -->, <!-- tabs:themes --> or <!-- footer -->.
const NAV = [['alpha', './#experience', '<span class="long">Tau </span>Alpha'], ['omega', './#omega', '<span class="long">Tau </span>Omega'], ['library', './library.html', 'Library'], ['meters', './meters.html', 'Meters'], ['themes', './themes.html', 'Themes'], ['technical', './technical.html', '<span class="long">Specifications</span><span class="short">Specs</span>']];
const TABS = {
  gallery: ['Themes', [['gallery', './themes.html', 'Gallery'], ['editor', './theme-editor.html', 'Theme editor']]],
  editor: ['Themes', [['gallery', './themes.html', 'Gallery'], ['editor', './theme-editor.html', 'Theme editor']]],
  technical: ['On this page', [['', '#formats', 'Formats'], ['', '#mera', 'Mera'], ['', '#cymo', 'Cymo'], ['', '#halcyon', 'Halcyon'], ['', '#talos', 'Talos'], ['', '#helios', 'Helios'], ['', '#meters', 'Meters'], ['', '#library', 'Library'], ['', '#card', 'Card'], ['', '#controls', 'Controls'], ['', '#hardware', 'Hardware'], ['', '#next', 'Coming in 0.9'], ['', '#limits', 'Limits']]],
};
const list = (items, on) => items.map(([key, href, text]) => `<a href="${href}"${key && key === on ? ' aria-current="page"' : ''}>${text}</a>`).join('');
const header = on => `<a class="skip" href="#main">Skip to content</a>
    <header class="site-header"><a class="brand" href="./" aria-label="Tau home">τ<span>tau</span></a><nav aria-label="Main navigation">${list(NAV, on)}</nav><a class="nav-cta" href="./#releases">Get Tau</a></header>`;
const tabs = on => `<nav class="tabs" aria-label="${TABS[on][0]}">${list(TABS[on][1], on)}</nav>`;
const footer = `<footer class="site-footer"><a class="brand" href="./" aria-label="Tau home">τ<span>tau</span></a><nav aria-label="More">${list([['', './#releases', 'Downloads'], ['', './#alpha-setup', 'Set up'], ['', './next.html', 'New in 0.9'], ['', './theme-editor.html', 'Theme editor'], ['', './model-lab.html', 'Pocket model'], ['', 'https://github.com/alfatreze/Tau-Alpha', 'Source ↗'], ['', 'https://github.com/alfatreze/Tau-Alpha/issues', 'Report a problem ↗']])}</nav><p>© 2026 Tau. Not affiliated with Analogue.</p></footer>`;
export const chrome = html => html.replace(/<!-- header:(\w*) -->/g, (_, on) => header(on)).replace(/<!-- tabs:(\w+) -->/g, (_, on) => tabs(on)).replace(/<!-- footer -->/g, () => footer);
