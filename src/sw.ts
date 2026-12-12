/// <reference lib="webworker" />

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>
}

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const action = event.action || 'open'
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (clients.length > 0) {
        const client = clients[0]
        client?.postMessage({ type: 'med-action', action })
        await client?.focus()
        return
      }
      const query = action === 'open' ? '' : `?action=${encodeURIComponent(action)}`
      await self.clients.openWindow(new URL(`.${query}`, self.registration.scope).href)
    })(),
  )
})
