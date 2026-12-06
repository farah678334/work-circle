// A small colored square with the file type, e.g. a red "PDF".

import { fileKind, kindLabels } from '../fileHelpers.js'

export default function FileIcon({ mimeType, name }) {
  const kind = fileKind(mimeType, name)
  // The color comes from the class, e.g. "file-icon pdf" (see index.css)
  return <span className={`file-icon ${kind}`}>{kindLabels[kind]}</span>
}
