importScripts('core.js', 'search.js');
onmessage = e => { const d = e.data; postMessage({ id: d.id, r: search(d.s, d.o) }); };
