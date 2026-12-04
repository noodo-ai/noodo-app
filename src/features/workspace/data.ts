import { Bot, Boxes } from 'lucide-react'

export const workspaceNavigation = [
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'resources', label: 'Resources', icon: Boxes },
] as const

export type WorkspacePage = typeof workspaceNavigation[number]['id']
