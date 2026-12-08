/* Code 777 — service worker: cache-first cho vỏ game để mở nhanh + chơi offline.
   File này PHẢI nằm ở thư mục gốc (cạnh index.html): scope của service worker
   bị giới hạn trong thư mục chứa nó, để trong assets/ thì không kiểm soát
   được index.html ở gốc và chế độ offline không hoạt động.
   Chỉ cache tài nguyên cùng origin; CDN (font/thư viện) và kết nối online
   (Supabase/MQTT/WebSocket) luôn đi qua mạng như bình thường. */
var CACHE = "code777-v2";
var CORE = [
  "./",
  "./index.html",
  "./assets/manifest.webmanifest",
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // CDN + realtime: để mạng xử lý
  if (req.mode === "navigate") {
    // Trang chính: ưu tiên bản mới khi có mạng, mất mạng thì dùng bản đã cache
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
        return res;
      }).catch(function () {
        return caches.match("./index.html", { ignoreSearch: true });
      })
    );
    return;
  }
  // Tài nguyên tĩnh cùng origin: cache-first, có mạng thì cập nhật nền
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
