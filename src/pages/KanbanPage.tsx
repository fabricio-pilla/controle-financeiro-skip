import { useEffect, useState } from 'react'
import { useCompany } from '@/contexts/CompanyContext'
import { kanbanService } from '@/services/kanban'
import type { KanbanCard } from '@/types/kanban'
import { KanbanBoard } from '@/components/kanban/KanbanBoard'
import { Loader2 } from 'lucide-react'

export default function KanbanPage() {
  const { currentCompany, currentRole } = useCompany()
  const [cards, setCards] = useState<KanbanCard[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const canManage = currentRole !== 'viewer'

  useEffect(() => {
    if (!currentCompany?.id) return
    let cancelled = false
    setIsLoading(true)
    kanbanService
      .list(currentCompany.id)
      .then((list) => {
        if (!cancelled) setCards(list)
      })
      .catch((err) => console.warn('[KanbanPage] Erro ao carregar cards:', err))
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [currentCompany?.id])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Planejamento</h1>
        <p className="text-sm text-slate-500 mt-1">
          Ideias, discussões e decisões da família — arraste os cards entre as colunas.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : (
        <KanbanBoard
          cards={cards}
          canManage={canManage}
          onCardsChange={(updater) => setCards((prev) => updater(prev))}
        />
      )}
    </div>
  )
}
