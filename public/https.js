// A page opened over plain http cannot work with folders or keep its copies, in any browser: go to the same address over https.
if (location.protocol === 'http:' && /(^|\.)tau-six2eight\.com$/.test(location.hostname)) location.replace('https:' + location.href.slice(5));
