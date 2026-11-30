import { Bot, LayoutGrid } from 'lucide-react'

export const workspaceNavigation = [
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'workspace', label: 'Workspace', icon: LayoutGrid },
] as const

export type WorkspacePage = typeof workspaceNavigation[number]['id']
