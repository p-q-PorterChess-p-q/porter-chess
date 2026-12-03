importScripts('core.js?v=202612031433', 'search.js?v=202612031433');
onmessage = e => { const d = e.data; postMessage({ id: d.id, r: search(d.s, d.o) }); };
