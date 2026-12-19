import { parentPort, workerData } from 'node:worker_threads'
import { renderOffice } from './office.js'
import engine from './office-core.cjs'

const { kind, draft, photos } = workerData
const file = await renderOffice(kind, draft, photos)
if (file.data.length > 3145728) throw Error('file exceeds preview budget')
const files = engine.unzipSync(file.data)
if (!files['[Content_Types].xml']) throw Error('invalid package')
if (kind === 'pptx') {
  for (let i = 0; i < file.count; i++) {
    const xml = engine.strFromU8(files['ppt/slides/slide' + (i + 1) + '.xml'])
    if (
      !xml.includes('<a:t>') ||
      !files['ppt/notesSlides/notesSlide' + (i + 1) + '.xml'] ||
      (photos[i] && !xml.includes('<p:pic>'))
    )
      throw Error('incomplete slide ' + (i + 1))
  }
}
parentPort.postMessage(file)
