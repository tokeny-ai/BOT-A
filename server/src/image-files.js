import { get } from 'node:https'
import { createPublicLookup, assertPublicUrl } from './public-url.js'
import { photos } from './photo-search.js'

const maxBytes = 3 * 1024 * 1024

// Only accept HTTPS candidates supplied by the allowlisted photo provider.
// Pin public DNS answers to this connection, never follow redirects.
async function download(url, signal) {
  const lookup = createPublicLookup()
  if (new URL(url).protocol !== 'https:' || !(await assertPublicUrl(url))) throw Error('无效图片地址')
  const response = await new Promise((resolve, reject) => {
    get(
      url,
      {
        agent: false,
        signal,
        lookup(host, opts, done) {
          lookup(host, { all: true }).then((rows) => {
            const addresses = rows.filter((r) => !opts.family || r.family === opts.family)
            if (!addresses.length) return done(Error('地址不可用'))
            if (opts.all) done(null, addresses)
            else done(null, addresses[0].address, addresses[0].family)
          }, done)
        },
      },
      resolve
    ).on('error', reject)
  })
  const parts = []
  let n = 0
  try {
    if (response.statusCode !== 200 || Number(response.headers['content-length']) > maxBytes)
      throw Error('图片不可用')
    for await (const part of response) {
      n += part.length
      if (n > maxBytes) throw Error('图片过大')
      parts.push(part)
    }
    return Buffer.concat(parts)
  } finally {
    response.destroy()
  }
}

export async function imageFiles(term, count, signal, provider = photos, read = download) {
  const choices = await provider(term)
  const limit = AbortSignal.any([signal, AbortSignal.timeout(11000)])
  const results = []
  const seen = new Set()
  for (const item of choices.slice(0, 7)) {
    signal.throwIfAborted()
    if (results.length >= count || limit.aborted) break
    if (seen.has(item.url)) continue
    seen.add(item.url)
    try {
      const bytes = await read(item.url, AbortSignal.any([limit, AbortSignal.timeout(3500)]))
      const signature = bytes.subarray(0, 8).toString('hex')
      const ext = signature.startsWith('ffd8ff') ? 'jpg' : signature === '89504e470d0a1a0a' ? 'png' : null
      if (!ext || !bytes.length || bytes.length > maxBytes) continue
      if (results.some((r) => r.bytes.equals(bytes))) continue
      results.push({
        name: term + '-' + (results.length + 1) + '.' + ext,
        bytes,
        mime: ext === 'jpg' ? 'image/jpeg' : 'image/png',
        source: item.source,
        title: item.title,
      })
    } catch {
      signal.throwIfAborted()
    }
  }
  return results
}
