// TCP-37: shown when a list is empty, with a helpful sentence
// (e.g. "No files in this folder yet.").

export default function EmptyState({ children }) {
  return <p className="empty">{children}</p>
}
