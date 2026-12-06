const appScope = new URL(self.registration.scope);
const commonScope = new URL("./common/", self.location.href);
const CACHE_PREFIX = `p-portal-${encodeURIComponent(appScope.pathname)}-`;
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const appName = appScope.pathname.split("/").filter(Boolean).at(-1);
const PRECACHE_URLS_BY_APP = {
  "shopping-list": [
    "./",
    "./index.html",
    "./items/edit.html",
    "./css/app.css",
    "./js/app.js",
    "./js/item-form.js",
    "./js/opfs-store.js",
    "./manifest.webmanifest",
    "./icons/icon-180.png",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "../common/register-service-worker.js",
    "../common/opfs-storage.js",
    "../common/base.css",
    "../common/ui-utils.js",
    "../common/help-state.js",
    "../common/components/help-toggle.js",
    "../common/components/help-content.js",
    "../common/components/link-button.js",
    "../common/components/integer-stepper.js",
  ],
};
const precacheUrls = PRECACHE_URLS_BY_APP[appName];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    if (!precacheUrls) {
      throw new Error(`事前キャッシュ対象が設定されていません: ${appName ?? appScope.pathname}`);
    }

    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(precacheUrls.map((path) => new URL(path, appScope).href));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const isAppPage = request.mode === "navigate";
  const isReadmeFile = /\/README\.md$/i.test(url.pathname);
  const isStaticAsset = /\.(?:css|js|png|webmanifest|svg|ico|jpe?g|woff2)$/.test(url.pathname);
  const isInAppScope = url.pathname.startsWith(appScope.pathname);
  const isSharedAsset = url.pathname.startsWith(commonScope.pathname);

  if (
    request.method !== "GET"
    || url.origin !== appScope.origin
    || (!isInAppScope && !isSharedAsset)
    || isReadmeFile
    || (!isAppPage && !isStaticAsset)
  ) {
    return;
  }

  event.respondWith(fetchWithOfflineFallback(request));
});

/**
 * ネットワークからレスポンスを取得します。通信に失敗した場合はキャッシュを使い、キャッシュにもない場合は503を返します。
 *
 * @param {Request} request 取得するリクエスト
 * @returns {Promise<Response>} リクエストへのレスポンス
 */
async function fetchWithOfflineFallback(request) {
  const cacheUrl = new URL(request.url);
  cacheUrl.search = "";
  cacheUrl.hash = "";
  const cache = await caches.open(CACHE_NAME);

  let response;
  try {
    response = await fetch(request);
  } catch {
    const cachedResponse = await cache.match(cacheUrl.href);
    if (cachedResponse) {
      return cachedResponse;
    }

    return new Response("オフラインのため、このページを表示できません。", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  if (response.ok) {
    try {
      await cache.put(cacheUrl.href, response.clone());
    } catch (error) {
      console.error("アプリのキャッシュを更新できませんでした。", error);
    }
  }

  return response;
}
