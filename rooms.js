import { createServer } from 'node:http'
import { WebSocketServer, WebSocket } from 'ws'
import { createRooms } from './src/explore/relay.js'

function rooms(server, id) {
  const http = server.httpServer
  if (!http) return
  server.middlewares.use((request, response, next) => {
    if (request.method === 'HEAD') response.setHeader('X-' + id + '-Rooms', 'local')
    next()
  })
  attachRooms(http, id)
}
export function localRooms(id) {
  const configure = server => rooms(server, id)
  return { name: 'snow-sim-rooms', configureServer: configure, configurePreviewServer: configure }
}

// The standalone relay accepts upgrades only from the configured game origin.
export function createRoomServer(id, site) {
  const http = createServer((request, response) => response.writeHead(404).end())
  http.maxConnections = 192
  attachRooms(http, id, new URL(site))
  return http
}

function attachRooms(http, id, site) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 16384, perMessageDeflate: false })
  const attach = createRooms()
  http.on('upgrade', (request, socket, head) => {
    // Vite handles other upgrade paths itself.
    if (request.url !== '/' + id + '-room') {
      if (site) socket.destroy()
      return
    }
    const { host, origin } = request.headers
    const allowed = site
      ? host === site.host && origin === site.origin
      : host && (origin === 'http://' + host || origin === 'https://' + host)
    if (!allowed) return socket.destroy()
    sockets.handleUpgrade(request, socket, head, (client) => {
      const session = attach((packet) => {
        if (client.readyState !== WebSocket.OPEN) return
        if (client.bufferedAmount > 262144) return client.terminate()
        client.send(JSON.stringify(packet))
        if (packet.type === 'close') client.close()
      })
      let allowance = 120,
        last = Date.now()
      const timeout = setTimeout(() => client.terminate(), 30000)
      timeout.unref()
      client.on('message', (message, binary) => {
        const now = Date.now()
        allowance = Math.min(120, allowance + (now - last) * 0.06) - 1
        last = now
        if (binary || allowance < 0) return client.terminate()
        timeout.refresh()
        try {
          session.read(JSON.parse(message))
        } catch {
          client.close(1007)
        }
      })
      client.on('error', () => client.terminate())
      client.on('close', () => {
        clearTimeout(timeout)
        session.disconnect()
      })
    })
  })
  http.once('close', () => sockets.close())
}
