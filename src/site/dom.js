// Page building. Text always becomes text: nothing that came from a file or a visitor is ever read as HTML.
if (location.protocol === 'http:' && location.hostname.endsWith('tau-six2eight.com')) location.replace('https:' + location.href.slice(5));      // writing to a card needs a secure page
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(3).filter(x => x != null && x !== false)); return e;
}
export const $ = s => document.querySelector(s);
export const link = (href, text, cls) => { let u; try { u = new URL(href, location.href); } catch { return document.createTextNode(text); } return ['https:', 'http:', 'blob:'].includes(u.protocol) ? h('a', { href: u.href, class: cls, rel: u.origin === location.origin ? null : 'noopener ugc' }, text) : document.createTextNode(text); };
export function save(name, bytes, type = 'application/octet-stream') { const u = URL.createObjectURL(new Blob([bytes], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
export const kb = n => n < 1024 ? `${n} B` : `${Math.round(n / 1024)} KB`;
export async function api(path, o) { let r, b; try { r = await fetch(`/api/${path}`, o); b = await r.json(); } catch { throw new Error('The server could not be reached. Please try again.'); } if (!r.ok) throw Object.assign(new Error(b.error || 'Something went wrong.'), { reasons: b.reasons, status: r.status }); return b; }
export const problemsList = (msg, why = []) => h('div', { class: 'notice bad', role: 'alert' }, h('strong', {}, msg), why.length ? h('ul', {}, why.map(w => h('li', {}, w))) : null);
