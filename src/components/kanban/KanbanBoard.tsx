import { useState } from 'react'
import { useCompany } from '@/contexts/CompanyContext'
import type { KanbanCard, KanbanStatus } from '@/types/kanban'
import { kanbanService } from '@/services/kanban'
import type { KanbanCardFormValues } from '@/components/kanban/KanbanCardModal'
import { KANBAN_COLUMNS } from '@/components/kanban/kanban-columns'
import { KanbanColumn } from '@/components/kanban/KanbanColumn'
import { KanbanCardModal } from '@/components/kanban/KanbanCardModal'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { toast as sonner } from 'sonner'
import { Plus } from 'lucide-react'

export interface CardUpdater {
  (prev: KanbanCard[]): KanbanCard[]
}

interface KanbanBoardProps {
  cards: KanbanCard[]
  canManage: boolean
  onCardsChange: (updater: CardUpdater) => void
}

export function KanbanBoard({ cards, canManage, onCardsChange }: KanbanBoardProps) {
  const { currentCompany } = useCompany()
  const [createColumn, setCreateColumn] = useState<KanbanStatus | null>(null)
  const [editingCard, setEditingCard] = useState<KanbanCard | null>(null)
  const [deletingCard, setDeletingCard] = useState<KanbanCard | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverCol, setDragOverCol] = useState<KanbanStatus | null>(null)
  const { toast } = useToast()

  const controlId = currentCompany?.id || ''

  const handleDrop = async (status: KanbanStatus) => {
    setDragOverCol(null)
    const cardId = draggingId
    setDraggingId(null)
    if (!cardId || !controlId) return
    const card = cards.find((c) => c.id === cardId)
    if (!card || card.status === status) return

    // Atualização otimista
    onCardsChange((prev) => prev.map((c) => (c.id === cardId ? { ...c, status } : c)))
    try {
      const moved = await kanbanService.move(controlId, cardId, status, 9999)
      onCardsChange((prev) => prev.map((c) => (c.id === cardId ? moved : c)))
    } catch (err) {
      console.warn('[KanbanBoard] Erro ao mover card:', err)
      onCardsChange((prev) => prev.map((c) => (c.id === cardId ? { ...card } : c)))
      toast({
        title: 'Erro ao mover card',
        description: 'Não foi possível salvar a nova coluna. Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  const handleCreate = async (values: KanbanCardFormValues) => {
    if (!controlId || !createColumn) return
    try {
      const created = await kanbanService.create(controlId, {
        title: values.title,
        description: values.description,
        status: createColumn,
        responsible: values.responsible,
        due_date: values.due_date,
        decision: values.decision,
        subtasks: values.subtasks,
        links: values.links,
      })
      onCardsChange((prev) => [...prev, created])
      setCreateColumn(null)
      sonner.success('Card criado com sucesso!')
    } catch (err) {
      console.warn('[KanbanBoard] Erro ao criar card:', err)
      sonner.error('Não foi possível criar o card.')
    }
  }

  const handleEdit = async (values: KanbanCardFormValues) => {
    if (!editingCard) return
    try {
      const updated = await kanbanService.update(editingCard.id, {
        title: values.title,
        description: values.description,
        responsible: values.responsible,
        due_date: values.due_date,
        decision: values.decision,
        subtasks: values.subtasks,
        links: values.links,
      })
      onCardsChange((prev) => prev.map((c) => (c.id === editingCard.id ? updated : c)))
      setEditingCard(null)
      sonner.success('Card atualizado!')
    } catch (err) {
      console.warn('[KanbanBoard] Erro ao editar card:', err)
      sonner.error('Não foi possível salvar as alterações.')
    }
  }

  const handleDelete = async () => {
    if (!deletingCard) return
    try {
      await kanbanService.delete(deletingCard.id)
      onCardsChange((prev) => prev.filter((c) => c.id !== deletingCard.id))
      setDeletingCard(null)
      sonner.success('Card excluído.')
    } catch (err) {
      console.warn('[KanbanBoard] Erro ao excluir card:', err)
      sonner.error('Não foi possível excluir o card.')
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button
            onClick={() => setCreateColumn('ideias')}
            className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-xl gap-2"
          >
            <Plus className="w-4 h-4" />
            Novo card
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {KANBAN_COLUMNS.map((col) => (
          <KanbanColumn
            key={col.id}
            column={col}
            cards={cards.filter((c) => c.status === col.id)}
            canManage={canManage}
            isDragOver={dragOverCol === col.id}
            draggingCardId={draggingId}
            onDragOverCol={setDragOverCol}
            onDropCard={handleDrop}
            onCardDragStart={setDraggingId}
            onEdit={setEditingCard}
            onDelete={setDeletingCard}
            onCreateCard={canManage ? setCreateColumn : undefined}
          />
        ))}
      </div>

      <KanbanCardModal
        open={createColumn !== null || editingCard !== null}
        title={editingCard ? 'Editar card' : 'Novo card'}
        initialTitle={editingCard?.title || ''}
        initialDescription={editingCard?.description || ''}
        initialResponsible={editingCard?.responsible || ''}
        initialDueDate={editingCard?.due_date || ''}
        initialDecision={editingCard?.decision || ''}
        initialSubtasks={editingCard?.subtasks || []}
        initialLinks={editingCard?.links || []}
        onOpenChange={(open) => {
          if (!open) {
            setCreateColumn(null)
            setEditingCard(null)
          }
        }}
        onSubmit={editingCard ? handleEdit : handleCreate}
      />

      <ConfirmDialog
        open={deletingCard !== null}
        onOpenChange={(open) => !open && setDeletingCard(null)}
        title="Excluir card"
        description={`Tem certeza que deseja excluir o card "${deletingCard?.title}"?`}
        onConfirm={handleDelete}
      />
    </div>
  )
}
