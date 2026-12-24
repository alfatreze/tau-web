import { h, api, problemsList } from './dom.js';
/* Wires a <form>: extra() returns { kind, file (Blob) } or throws what is missing. */
export function submitForm(form, extra) {
  const out = form.querySelector('.form-result'), send = form.querySelector('[type=submit]');
  form.addEventListener('submit', async e => {
    e.preventDefault(); out.replaceChildren(h('p', { role: 'status' }, 'Sending…')); send.disabled = true;
    try { const d = new FormData(form), x = await extra(); d.delete('pick'); d.set('kind', x.kind); d.set('file', x.file, 'upload'); await api('submit', { method: 'POST', body: d }); form.reset(); form.dispatchEvent(new Event('sent')); out.replaceChildren(h('p', { class: 'notice good', role: 'status' }, h('strong', {}, 'Thank you. '), 'It is waiting for review. It appears here once it is approved. There is no account and no email, so check back in a few days.')); }
    catch (err) { out.replaceChildren(problemsList(err.message, err.reasons)); } finally { send.disabled = false; }
  });
}
