export function RightPanel({ open }: { open: boolean }) {
  return (
    <aside id="workspace-right-panel" className="right-panel" aria-label="Resources"
      aria-hidden={!open} inert={!open}>
      <div className="panel-empty">
        <h2>Resources</h2>
        <p>No resources yet.</p>
      </div>
    </aside>
  )
}
