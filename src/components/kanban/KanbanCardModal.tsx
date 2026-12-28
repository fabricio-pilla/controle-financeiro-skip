import { useEffect, useState } from 'react'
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

interface KanbanCardModalProps {
  open: boolean
  title: string
  initialTitle: string
  initialDescription: string
  onOpenChange: (open: boolean) => void
  onSubmit: (title: string, description: string) => Promise<void>
}

export function KanbanCardModal({
  open,
  title,
  initialTitle,
  initialDescription,
  onOpenChange,
  onSubmit,
}: KanbanCardModalProps) {
  const [name, setName] = useState(initialTitle)
  const [desc, setDesc] = useState(initialDescription)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setName(initialTitle)
      setDesc(initialDescription)
    }
  }, [open, initialTitle, initialDescription])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setIsSubmitting(true)
    try {
      await onSubmit(trimmed, desc.trim())
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Defina o título e a descrição do card do planejamento.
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
              rows={4}
            />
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
