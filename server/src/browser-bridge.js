import { request as plain, createServer } from 'node:http'
import { request as secure } from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { isPrivateIp } from './public-url.js'

// The browser has no external route. Resolve each GET here and pin its address,
// including subresources and every redirect. No cookies or credentials cross.
export function bridge() {
  if (!process.env.BROWSER_TOKEN) return
  const proxy = createServer({ headersTimeout: 8000, requestTimeout: 16000 }, async (req, res) => {
    function reject() {
      if (!res.headersSent) res.writeHead(403, { 'x-bridge-error': 'blocked' })
      res.end()
    }
    try {
      if (req.method !== 'GET' || req.headers['x-bridge'] !== process.env.BROWSER_TOKEN) return reject()
      const url = new URL(new URL(req.url, 'http://broker').searchParams.get('url'))
      const host = url.hostname.toLowerCase()
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.port ||
        url.username ||
        url.password ||
        isIP(host) ||
        !host.includes('.') ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host.endsWith('.localhost') ||
        host.includes(':')
      )
        return reject()
      const records = await lookup(host, { all: true })
      if (!records.length || records.some((r) => isPrivateIp(r.address) || /^198\.(18|19)\./.test(r.address)))
        return reject()
      const ip = records.find((r) => r.family === 4)
      if (!ip) return reject()
      const handler = url.protocol === 'https:' ? secure : plain
      const remote = handler(
        url,
        {
          agent: false,
          family: 4,
          lookup: (_h, _o, cb) => cb(null, ip.address, 4),
          headers: {
            'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/145.0.0.0 Safari/537.36',
            'accept-encoding': 'identity',
          },
          signal: AbortSignal.timeout(11000),
        },
        async (upstream) => {
          const chunks = []
          let size = 0
          try {
            for await (const bytes of upstream) {
              size += bytes.length
              if (size > 3500000) throw Error()
              chunks.push(bytes)
            }
            const headers = { 'content-type': upstream.headers['content-type'] || 'text/plain' }
            for (const key of [
              'content-encoding',
              'access-control-allow-origin',
              'content-security-policy',
              'x-content-type-options',
            ])
              if (upstream.headers[key]) headers[key] = upstream.headers[key]
            if (upstream.headers.location)
              headers['x-location'] = new URL(upstream.headers.location, url).href
            res.writeHead(upstream.statusCode, headers)
            res.end(Buffer.concat(chunks))
          } catch {
            reject()
          }
        }
      )
      remote.on('error', reject)
      remote.end()
    } catch {
      reject()
    }
  })
  proxy.maxConnections = 36
  proxy.listen(9091, '0.0.0.0')
}
