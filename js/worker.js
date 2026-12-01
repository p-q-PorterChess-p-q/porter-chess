importScripts('core.js?v=202612011528', 'search.js?v=202612011528');
onmessage = e => { const d = e.data; postMessage({ id: d.id, r: search(d.s, d.o) }); };
