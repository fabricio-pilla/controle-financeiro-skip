import { useEffect, useState } from 'react'
import type { KanbanCardSubtask } from '@/types/kanban'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { X, Plus } from 'lucide-react'

export interface KanbanCardFormValues {
  title: string
  description: string
  responsible: string
  due_date: string
  decision: string
  subtasks: KanbanCardSubtask[]
}

interface KanbanCardModalProps {
  open: boolean
  title: string
  initialTitle: string
  initialDescription: string
  initialResponsible?: string
  initialDueDate?: string
  initialDecision?: string
  initialSubtasks?: KanbanCardSubtask[]
  onOpenChange: (open: boolean) => void
  onSubmit: (values: KanbanCardFormValues) => Promise<void>
}

export function KanbanCardModal({
  open,
  title,
  initialTitle,
  initialDescription,
  initialResponsible = '',
  initialDueDate = '',
  initialDecision = '',
  initialSubtasks = [],
  onOpenChange,
  onSubmit,
}: KanbanCardModalProps) {
  const [name, setName] = useState(initialTitle)
  const [desc, setDesc] = useState(initialDescription)
  const [responsible, setResponsible] = useState(initialResponsible)
  const [dueDate, setDueDate] = useState(initialDueDate)
  const [decision, setDecision] = useState(initialDecision)
  const [subtasks, setSubtasks] = useState<KanbanCardSubtask[]>([])
  const [newSubtask, setNewSubtask] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setName(initialTitle)
      setDesc(initialDescription)
      setResponsible(initialResponsible)
      setDueDate(initialDueDate)
      setDecision(initialDecision)
      setSubtasks(initialSubtasks.map((s) => ({ ...s })))
      setNewSubtask('')
    }
  }, [
    open,
    initialTitle,
    initialDescription,
    initialResponsible,
    initialDueDate,
    initialDecision,
    initialSubtasks,
  ])

  const addSubtask = () => {
    const text = newSubtask.trim()
    if (!text) return
    setSubtasks((prev) => [
      ...prev,
      {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: text,
        done: false,
      },
    ])
    setNewSubtask('')
  }

  const removeSubtask = (id: string) => {
    setSubtasks((prev) => prev.filter((s) => s.id !== id))
  }

  const toggleSubtask = (id: string) => {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setIsSubmitting(true)
    try {
      await onSubmit({
        title: trimmed,
        description: desc.trim(),
        responsible: responsible.trim(),
        due_date: dueDate,
        decision: decision.trim(),
        subtasks,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Defina os dados do card do planejamento — responsável, prazo e decisão são opcionais.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="kanban-card-title">Título</Label>
            <Input
              id="kanban-card-title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Avaliar plano de internet"
              maxLength={200}
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="kanban-card-description">Descrição</Label>
            <Textarea
              id="kanban-card-description"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Detalhe a ideia, o que precisa ser decidido..."
              maxLength={2000}
              rows={3}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="kanban-card-responsible">Responsável</Label>
              <Input
                id="kanban-card-responsible"
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
                placeholder="Ex.: Fabricio"
                maxLength={120}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kanban-card-due-date">Prazo (opcional)</Label>
              <Input
                id="kanban-card-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="kanban-card-decision">Decisão (opcional)</Label>
            <Textarea
              id="kanban-card-decision"
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              placeholder="Ex.: vamos cancelar o Clube Country"
              maxLength={2000}
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label>Subtarefas</Label>
            {subtasks.length > 0 && (
              <ul className="space-y-1.5">
                {subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5"
                  >
                    <input
                      id={`subtask-check-${st.id}`}
                      type="checkbox"
                      checked={st.done}
                      onChange={() => toggleSubtask(st.id)}
                      className="h-4 w-4 accent-indigo-600 cursor-pointer"
                    />
                    <label
                      htmlFor={`subtask-check-${st.id}`}
                      className={`flex-1 text-sm cursor-pointer min-w-0 truncate ${
                        st.done ? 'line-through text-slate-400' : 'text-slate-700'
                      }`}
                    >
                      {st.title}
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-slate-400 hover:text-rose-600 shrink-0"
                      aria-label={`Remover subtarefa ${st.title}`}
                      onClick={() => removeSubtask(st.id)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input
                id="kanban-card-new-subtask"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addSubtask()
                  }
                }}
                placeholder="Nova subtarefa..."
                maxLength={200}
                autoComplete="off"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="Adicionar subtarefa"
                onClick={addSubtask}
                disabled={!newSubtask.trim()}
              >
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || isSubmitting}
              className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white"
            >
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
