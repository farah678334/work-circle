import { Router } from 'express'
import { requireAuth } from '../middleware/requireAuth.js'
import multer from 'multer'
import { randomUUID } from 'crypto'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
})

const router = Router()

// 1) All folders the person is allowed to open
router.get('/folders', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('folders')
    .select('id, name, access, department_id')
    .order('name')
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 2) The files inside one folder
router.get('/folders/:id/files', requireAuth, async (req, res) => {
  const { data, error } = await req.supabase
    .from('files')
    .select('id, name, size_bytes, mime_type, created_at, uploader:profiles!uploaded_by(full_name)')
    .eq('folder_id', req.params.id)
    .order('created_at', { ascending: false })
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

// 3) Upload a file into a folder (form-data, field name: file)
router.post('/folders/:id/files', requireAuth, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too big. The limit is 10 MB.' })
    }
    if (err) return res.status(400).json({ error: err.message })
    if (!req.file) return res.status(400).json({ error: 'Choose a file to upload' })

    const folderId = req.params.id
    // keep the real name for display (fixes Arabic names), clean it for the storage path
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8')
    const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const fileId = randomUUID()
    const storagePath = `folders/${folderId}/${fileId}-${safeName}`

    // 1) put the file in the private bucket (the database decides if this is allowed)
    const { error: upError } = await req.supabase.storage
      .from('files')
      .upload(storagePath, req.file.buffer, { contentType: req.file.mimetype })
    if (upError) {
      return res.status(403).json({ error: 'You are not allowed to upload to this folder' })
    }

    // 2) add the row that makes it appear in the list
    const { error: rowError } = await req.supabase.from('files').insert({
      id: fileId,
      folder_id: folderId,
      uploaded_by: req.user.id,
      name,
      storage_path: storagePath,
      size_bytes: req.file.size,
      mime_type: req.file.mimetype,
    })
    if (rowError) {
      await req.supabase.storage.from('files').remove([storagePath]) // clean up
      return res.status(400).json({ error: rowError.message })
    }

    res.status(201).json({
      id: fileId,
      name,
      size_bytes: req.file.size,
      mime_type: req.file.mimetype,
      folder_id: folderId,
    })
  })
})
// 4) Temporary link to open a file (works for 60 seconds)
router.get('/files/:id/link', requireAuth, async (req, res) => {
  // the database only returns the file if this person is allowed to see it
  const { data: file, error } = await req.supabase
    .from('files')
    .select('name, storage_path')
    .eq('id', req.params.id)
    .maybeSingle()
  if (error) return res.status(400).json({ error: error.message })
  if (!file) return res.status(404).json({ error: 'File not found' })

  // ?download=1 makes the browser save the file instead of showing it
  const options = req.query.download ? { download: file.name } : undefined
  const { data, error: linkError } = await req.supabase.storage
    .from('files')
    .createSignedUrl(file.storage_path, 60, options)
  if (linkError) return res.status(403).json({ error: 'You are not allowed to open this file' })

  res.json({ url: data.signedUrl, name: file.name, expires_in: 60 })
})

// 5) Send a file in a chat (form-data: file, and optional body text)
router.post('/chats/:id/files', requireAuth, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too big. The limit is 10 MB.' })
    }
    if (err) return res.status(400).json({ error: err.message })
    if (!req.file) return res.status(400).json({ error: 'Choose a file to send' })

    const chatId = req.params.id
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8')
    const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const fileId = randomUUID()
    const storagePath = `chats/${chatId}/${fileId}-${safeName}`

    // 1) the file goes into the private bucket (the database checks the person may post here)
    const { error: upError } = await req.supabase.storage
      .from('files')
      .upload(storagePath, req.file.buffer, { contentType: req.file.mimetype })
    if (upError) {
      return res.status(403).json({ error: 'You are not allowed to send files in this chat' })
    }

    // 2) the file row
    const { error: rowError } = await req.supabase.from('files').insert({
      id: fileId,
      conversation_id: chatId,
      uploaded_by: req.user.id,
      name,
      storage_path: storagePath,
      size_bytes: req.file.size,
      mime_type: req.file.mimetype,
    })
    if (rowError) {
      await req.supabase.storage.from('files').remove([storagePath])
      return res.status(400).json({ error: rowError.message })
    }

    // 3) the message that carries the file
    const { data: message, error: msgError } = await req.supabase
      .from('messages')
      .insert({
        conversation_id: chatId,
        sender_id: req.user.id,
        body: (req.body?.body || '').trim(),
        file_id: fileId,
      })
      .select('id, conversation_id, sender_id, body, created_at, file_id, sender:profiles!sender_id(full_name), file:files!file_id(id, name, size_bytes, mime_type)')
      .single()
    if (msgError) {
      await req.supabase.from('files').delete().eq('id', fileId)
      await req.supabase.storage.from('files').remove([storagePath])
      return res.status(400).json({ error: msgError.message })
    }

    res.status(201).json(message)
  })
})

export default router