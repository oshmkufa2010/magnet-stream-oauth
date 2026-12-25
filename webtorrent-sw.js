/**
 * 浏览器 P2P 播放用的 Service Worker：把 <video> 对 /webtorrent/ 的请求转给页面里的 WebTorrent，
 * 再把页面给的数据块作为 HTTP 流返回。只处理这个路径，不缓存任何东西；用户选了 P2P 播放才会注册。
 *
 * 和页面之间的协议与 webtorrent 自带的 sw.min.js 相同（页面一侧是它的 BrowserServer），不直接用它是因为：
 * - 它把请求发给所有标签页、谁先答用谁：几个标签页播放不同的种子时，别的标签页会抢先回 404。这里只问发起请求的页面
 * - 它会在 5 秒没有新数据时断开流，下载慢时播放中断
 */
const PREFIX = new URL("webtorrent/", self.registration.scope).href
/** 页面这么久没有应答（页面正在关闭等）就放弃 */
const REPLY_TIMEOUT_MS = 30_000

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))
// 强制刷新后的页面不受 Service Worker 控制，由页面主动要求接管
self.addEventListener("message", (event) => {
  if (event.data === "claim") event.waitUntil(self.clients.claim())
})

self.addEventListener("fetch", (event) => {
  const { url } = event.request
  if (!url.startsWith(PREFIX)) return
  const path = url.slice(PREFIX.length)
  // 播放期间页面定时请求它，避免浏览器把空闲的 Service Worker 停掉
  if (path.startsWith("keepalive/")) event.respondWith(new Response())
  // BrowserServer 启动时用它检测流能不能取消
  else if (path.startsWith("cancel/")) event.respondWith(new Response(new ReadableStream()))
  else event.respondWith(serve(event))
})

const serve = async ({ clientId, request }) => {
  const client = clientId ? await self.clients.get(clientId) : undefined
  if (!client) return new Response(null, { status: 404 })

  const { port1: port, port2 } = new MessageChannel()
  const reply = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), REPLY_TIMEOUT_MS)
    port.onmessage = ({ data }) => {
      clearTimeout(timer)
      resolve(data)
    }
    client.postMessage({
      type: "webtorrent",
      url: request.url,
      method: request.method,
      headers: Object.fromEntries(request.headers),
      scope: self.registration.scope,
      destination: request.destination
    }, [port2])
  })
  if (reply === null) return new Response(null, { status: 504 })

  const init = { status: reply.status, headers: reply.headers }
  // true 是要下一块数据，false 是不再需要
  const stop = () => {
    port.onmessage = null
    port.postMessage(false)
  }
  if (reply.body !== "STREAM") {
    stop()
    return new Response(reply.body || null, init)
  }
  return new Response(
    new ReadableStream({
      pull: (controller) =>
        new Promise((resolve) => {
          port.onmessage = ({ data }) => {
            if (data) {
              controller.enqueue(data)
            } else {
              stop()
              controller.close()
            }
            resolve()
          }
          port.postMessage(true)
        }),
      cancel: stop
    }),
    init
  )
}
