// Files page (TCP-20): the folders I may open, and the files inside one folder.
// The open folder's id is in the address: /files/<id>. No id = show the folders.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../AuthContext.jsx'
import { MAX_FILE_SIZE, TOO_BIG_MESSAGE, formatSize, openFile } from '../fileHelpers.js'
import FileIcon from '../components/FileIcon.jsx'
import Loading from '../components/Loading.jsx'
import ErrorBox from '../components/ErrorBox.jsx'
import EmptyState from '../components/EmptyState.jsx'

// Readable names for the folder access types from the database
const accessLabels = {
  department: 'Department',
  all_staff: 'All staff',
  managers: 'Managers only',
}

// Managers = these roles (same list as is_manager() in the database)
const managerRoles = ['head', 'hr', 'director', 'admin']

// May this person upload into this folder? Same rule as the database
// (can_upload_to_folder): department folder -> people of that department (or admin);
// "All staff" and "Managers only" -> managers.
// This only hides the button. The database still checks every upload.
function canUpload(folder, user) {
  if (folder.access === 'department') {
    return folder.department_id === user.department_id || user.role === 'admin'
  }
  return managerRoles.includes(user.role)
}

export default function Files() {
  const { folderId } = useParams()

  const [folders, setFolders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Only the folders I may open (the database decides)
  const loadFolders = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setFolders(await apiFetch('/api/folders'))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFolders()
  }, [loadFolders])

  const openFolder = folders.find((folder) => folder.id === folderId)

  // A folder is open: show its files
  if (openFolder) {
    // key = folder id: a fresh file list for every folder
    return <FolderFiles key={openFolder.id} folder={openFolder} />
  }

  return (
    <div className="page">
      <h1>Files</h1>

      {loading && <Loading text="Loading folders…" />}
      {error && <ErrorBox message={error} onRetry={loadFolders} />}
      {folderId && !loading && !error && (
        <ErrorBox message="This folder was not found, or you are not allowed to open it." />
      )}
      {!loading && !error && folders.length === 0 && (
        <EmptyState>You don't have any folders yet. They appear here when HR or your department shares one.</EmptyState>
      )}

      <div className="folder-grid">
        {folders.map((folder) => (
          <Link key={folder.id} to={`/files/${folder.id}`} className="folder-card">
            <span className="folder-name">{folder.name}</span>
            <span className={`access-label ${folder.access}`}>{accessLabels[folder.access]}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

// The files inside one folder, plus the Upload button
function FolderFiles({ folder }) {
  const { user } = useAuth()
  const mayUpload = canUpload(folder, user)

  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState('') // name of the file being uploaded
  const [uploadError, setUploadError] = useState('')

  const fileInputRef = useRef(null) // the hidden <input type="file">

  // Newest first (the backend sorts them)
  const loadFiles = useCallback(async () => {
    try {
      setFiles(await apiFetch(`/api/folders/${folder.id}/files`))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [folder.id])

  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  // "Try again" after the list failed to load
  function retryFiles() {
    setLoading(true)
    setError('')
    loadFiles()
  }

  // Runs when a file was chosen in the browser's file window
  async function handleFileChosen(event) {
    const file = event.target.files[0]
    event.target.value = '' // so choosing the same file again still works
    if (!file) return

    setUploadError('')

    // Check the size here first: no need to send 50 MB just to hear "too big"
    if (file.size > MAX_FILE_SIZE) {
      setUploadError(TOO_BIG_MESSAGE)
      return
    }

    // Files are sent as FormData (like a form with a file field), field name "file".
    // api.js sees FormData and lets the browser set the right Content-Type itself.
    const formData = new FormData()
    formData.append('file', file)

    setUploading(file.name)
    try {
      await apiFetch(`/api/folders/${folder.id}/files`, { method: 'POST', body: formData })
      await loadFiles() // show the new file in the list
    } catch (err) {
      // e.g. 403 "You are not allowed to upload to this folder", 413 "File is too big"
      setUploadError(err.message)
    } finally {
      setUploading('')
    }
  }

  return (
    <div className="page">
      <Link to="/files" className="back-link">
        ← All folders
      </Link>

      <div className="files-top">
        <div>
          <h1>{folder.name}</h1>
          <span className={`access-label ${folder.access}`}>{accessLabels[folder.access]}</span>
        </div>

        {mayUpload ? (
          <>
            {/* The real file input is hidden; this nicer button "clicks" it */}
            <button
              className="primary-button"
              onClick={() => fileInputRef.current.click()}
              disabled={Boolean(uploading)}
            >
              {uploading ? 'Uploading…' : 'Upload file'}
            </button>
            <input type="file" ref={fileInputRef} onChange={handleFileChosen} hidden />
          </>
        ) : (
          <span className="read-only-tag">View only</span>
        )}
      </div>

      {uploading && <p className="notice">Uploading {uploading}…</p>}
      {uploadError && <ErrorBox message={uploadError} />}

      {loading && <Loading text="Loading files…" />}
      {error && <ErrorBox message={error} onRetry={retryFiles} />}
      {!loading && !error && files.length === 0 && (
        <EmptyState>
          No files in this folder yet.{mayUpload && ' Press "Upload file" to add the first one.'}
        </EmptyState>
      )}

      <div className="file-list">
        {files.map((file) => (
          <div key={file.id} className="file-row">
            <FileIcon mimeType={file.mime_type} name={file.name} />

            <div className="file-info">
              <span className="file-name">{file.name}</span>
              <span className="file-meta">
                {file.uploader?.full_name || 'Unknown'} · {formatDate(file.created_at)} ·{' '}
                {formatSize(file.size_bytes)}
              </span>
            </div>

            <div className="file-actions">
              {/* Each button asks for a fresh 60-second link at click time */}
              <button className="secondary-button" onClick={() => openFile(file.id)}>
                Open
              </button>
              <button className="secondary-button" onClick={() => openFile(file.id, true)}>
                Download
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// "3 Dec 2026" (Beirut time, like the rest of the app)
function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Beirut',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
