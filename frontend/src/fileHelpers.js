// Small helpers shared by the Files page (TCP-20) and files in chat (TCP-21).

import { apiFetch } from './api.js'

// Same limit as the backend: 10 MB. We check it in the browser first,
// so people don't wait for a big upload that will be refused anyway.
export const MAX_FILE_SIZE = 10 * 1024 * 1024
export const TOO_BIG_MESSAGE = 'This file is bigger than 10 MB. Please choose a smaller file.'

// 2048 -> "2 KB", 3500000 -> "3.3 MB"
export function formatSize(bytes) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// What kind of file is it? Used to pick the icon (label + color).
export function fileKind(mimeType = '', name = '') {
  const ext = name.split('.').pop().toLowerCase()
  if (mimeType === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType.includes('word') || ['doc', 'docx'].includes(ext)) return 'word'
  if (mimeType.includes('sheet') || mimeType.includes('excel') || ['xls', 'xlsx', 'csv'].includes(ext)) {
    return 'excel'
  }
  return 'other'
}

// The short text shown inside the icon
export const kindLabels = { pdf: 'PDF', word: 'DOC', excel: 'XLS', image: 'IMG', other: 'FILE' }

// Open or download a file.
// Files are private, so we ask the backend for a link that works for 60 seconds,
// right when the person clicks (never earlier, or it could already be expired).
export async function openFile(fileId, download = false) {
  // Browsers block new tabs opened AFTER waiting for the server, so for "Open"
  // we open an empty tab now (during the click) and fill in the address later.
  const newTab = download ? null : window.open('', '_blank')

  try {
    const { url } = await apiFetch(`/api/files/${fileId}/link${download ? '?download=1' : ''}`)

    if (download) {
      // A temporary invisible link: clicking it makes the browser save the file
      const link = document.createElement('a')
      link.href = url
      link.click()
    } else if (newTab) {
      newTab.location.href = url
    } else {
      window.location.href = url // tab was blocked: open it here instead
    }
  } catch (err) {
    newTab?.close()
    alert(err.message) // e.g. "You are not allowed to open this file"
  }
}
