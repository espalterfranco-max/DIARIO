const CACHE = "diario-v2";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "diario-estado").map(k => caches.delete(k)))));
  self.clients.claim();
});
// Red primero (para recibir actualizaciones), caché si no hay internet.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});

// ---- Recordatorios ----
function hoy() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
async function resumen() {
  try { const c = await caches.open("diario-estado"); const r = await c.match("estado.json"); if (!r) return null;
    const s = await r.json(); return s.date === hoy() ? s : { n: 0, k: 0, p: 0, goalK: s.goalK, goalP: s.goalP }; } catch (e) { return null; }
}
self.addEventListener("push", e => {
  let slot = "cena"; try { slot = (e.data && e.data.json().slot) || slot; } catch (_) {}
  e.waitUntil((async () => {
    const s = await resumen();
    let title, body;
    if (!s || !s.n) {
      title = slot === "almuerzo" ? "¿Qué desayunaste?" : "Todavía no anotaste nada hoy";
      body = slot === "almuerzo" ? "Anotá el desayuno y el almuerzo antes de que se te olviden." : "Tomate un minuto para cargar lo que comiste.";
    } else if (slot === "almuerzo") {
      title = "Llevás " + s.k + " kcal hoy";
      body = "¿Ya cargaste el almuerzo? Te faltan " + Math.max(0, s.goalP - s.p) + " g de proteína.";
    } else {
      const left = s.goalK - s.k;
      title = left >= 0 ? "Te quedan " + left + " kcal" : "Hoy pasaste por " + (-left) + " kcal";
      body = "¿Anotaste la merienda y la cena? Proteína: " + s.p + " de " + s.goalP + " g.";
    }
    await self.registration.showNotification(title, { body, icon: "icon-192.png", badge: "icon-192.png", tag: "recordatorio", renotify: true });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) { if ("focus" in w) return w.focus(); }
    return self.clients.openWindow("./");
  }));
});
