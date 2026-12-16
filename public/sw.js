const CACHE_NAME = 'audile-v2';
const SHARE_CACHE_NAME = 'audile-share-target';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('audile-v') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

function montarTextoCompartilhado(formData) {
  const title = String(formData.get('title') || '').trim();
  const text = String(formData.get('text') || '').trim();
  const url = String(formData.get('url') || '').trim();
  const partes = [];

  if (title) {
    partes.push(title);
  }
  if (text && text !== title) {
    partes.push(text);
  }
  if (url && !text.includes(url)) {
    partes.push(url);
  }

  return partes.join('\n\n');
}

async function salvarCompartilhamento(request) {
  const escopo = self.registration.scope;
  try {
    const formData = await request.formData();
    await caches.delete(SHARE_CACHE_NAME);
    const cache = await caches.open(SHARE_CACHE_NAME);

    const arquivos = [];
    const enviados = formData.getAll('files');
    for (let i = 0; i < enviados.length; i += 1) {
      const item = enviados[i];
      if (!item || typeof item.size !== 'number' || item.size === 0) {
        continue;
      }
      const chave = new URL(`./__shared__/file-${i}`, escopo).href;
      const tipo = item.type || 'application/octet-stream';
      const nome = item.name || `arquivo-${i}`;
      await cache.put(chave, new Response(item, { headers: { 'Content-Type': tipo } }));
      arquivos.push({ chave, nome, tipo: item.type || '' });
    }

    const texto = montarTextoCompartilhado(formData);
    const metaChave = new URL('./__shared__/meta.json', escopo).href;
    await cache.put(
      metaChave,
      new Response(JSON.stringify({ texto, arquivos }), {
        headers: { 'Content-Type': 'application/json' }
      })
    );

    return Response.redirect(new URL('./?shared=1', escopo).href, 303);
  } catch {
    return Response.redirect(new URL('./', escopo).href, 303);
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.method === 'POST') {
    const shareUrl = new URL('./share-target', self.registration.scope);
    if (url.pathname === shareUrl.pathname) {
      event.respondWith(salvarCompartilhamento(event.request));
    }
    return;
  }

  if (event.request.method !== 'GET') return;

  const ehCompartilhamento = url.searchParams.get('shared') === '1';

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && !ehCompartilhamento) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return undefined;
        })
      )
  );
});
