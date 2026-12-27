// オフラインで遊ぶための Service Worker（2026-12-27）
// - ページ・スクリプト・データ（html/js/css/json）：ネットがあれば最新を取り、取れたら保存。ネットがなければ保存分を使う
// - 画像：保存分があればそれを出し、裏で更新する。最初のインストール時に data/precache.json の画像をまとめて保存する
// - 一枚絵（reward_*）は公開版にないので保存の対象にならない
const CACHE = "chosashi-v1";
const CORE = ["./", "index.html", "style.css", "fx.js", "game.js", "manifest.json", "icon-192.png", "icon-512.png", "data/game.json"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    try {                                   // 画像は失敗しても、インストール自体は成功させる
      const res = await fetch("data/precache.json", { cache: "no-cache" });
      const list = (await res.json()).files || [];
      await Promise.allSettled(list.map((u) => cache.add(u)));
    } catch (err) { /* 画像は見たときに保存される */ }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isImage = /\.(webp|png|jpg|jpeg|svg)$/i.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (isImage) {                          // 画像：保存分を先に出し、裏で更新
      const fresh = fetch(req).then((r) => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
      return hit || (await fresh) || Response.error();
    }
    try {                                   // ページ・データ：まずネット、だめなら保存分
      const r = await fetch(req);
      if (r.ok) cache.put(req, r.clone());
      return r;
    } catch (err) {
      return hit || (req.mode === "navigate" ? await cache.match("index.html") : Response.error());
    }
  })());
});
