const fs = require('node:fs')
const blobs = fs.readFileSync('engine.js', 'utf8').matchAll(/atob\('([^']+)'\)/g)
for (const ext of ['wasm', 'js']) {
  fs.writeFileSync('stockfish-17.1-lite-single-03e3232.' + ext, Buffer.from(blobs.next().value[1], 'base64'))
}
