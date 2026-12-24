// tau-six2eight.com -> alpha.tau-six2eight.com, same path. Its own Worker, so the site's static files stay free of one.
export default { fetch(req) { const u = new URL(req.url); return Response.redirect(`https://alpha.tau-six2eight.com${u.pathname}${u.search}`, 301); } };
