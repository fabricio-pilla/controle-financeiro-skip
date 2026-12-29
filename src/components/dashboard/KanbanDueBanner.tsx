import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCompany } from '@/contexts/CompanyContext'
import { kanbanService } from '@/services/kanban'
import type { KanbanCard } from '@/types/kanban'
import { formatDateBR } from '@/lib/formatters'
import { AlertCircle, CalendarClock, ExternalLink, KanbanSquare } from 'lucide-react'

const WARNING_DAYS = 3

/** Diferença em dias entre hoje e a data (YYYY-MM-DD), no fuso local. */
const diffDaysFromToday = (dateStr: string): number => {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return NaN
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(y, m - 1, d)
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

/**
 * Banner de lembretes de prazo dos cards do Kanban de planejamento.
 * Mostra cards não concluídos com prazo vencido ou vencendo nos próximos
 * WARNING_DAYS dias. É apenas leitura (estado derivado dos cards) — não
 * persiste alertas, portanto nunca duplica.
 */
export function KanbanDueBanner() {
  const { currentCompany } = useCompany()
  const [cards, setCards] = useState<KanbanCard[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!currentCompany?.id) return
    let cancelled = false
    setIsLoading(true)
    kanbanService
      .list(currentCompany.id)
      .then((list) => {
        if (!cancelled) setCards(list)
      })
      .catch((err) => console.warn('[KanbanDueBanner] Erro ao carregar cards:', err))
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [currentCompany?.id])

  // Cards com prazo em alerta, do mais urgente para o menos urgente
  const alertCards = cards
    .filter((c) => {
      if (c.status === 'concluido') return false
      if (!c.due_date) return false
      const diff = diffDaysFromToday(c.due_date)
      return Number.isFinite(diff) && diff <= WARNING_DAYS
    })
    .map((c) => {
      const diff = diffDaysFromToday(c.due_date)
      let badgeText: string
      let severity: 'overdue' | 'today' | 'near'
      if (diff < 0) {
        badgeText = `Vencido há ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'dia' : 'dias'}`
        severity = 'overdue'
      } else if (diff === 0) {
        badgeText = 'Prazo hoje'
        severity = 'today'
      } else {
        badgeText = `Vence em ${diff} ${diff === 1 ? 'dia' : 'dias'}`
        severity = 'near'
      }
      return { card: c, dueDate: c.due_date, badgeText, severity }
    })
    .sort((a, b) => diffDaysFromToday(a.dueDate) - diffDaysFromToday(b.dueDate))

  if (isLoading || alertCards.length === 0) {
    return null
  }

  const overdueCount = alertCards.filter((a) => a.severity === 'overdue').length

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 shadow-sm ${
        overdueCount > 0
          ? 'bg-gradient-to-r from-rose-50 via-amber-50/50 to-rose-50/30 border-rose-200'
          : 'bg-gradient-to-r from-amber-50 via-orange-50/40 to-amber-50/20 border-amber-200'
      }`}
      role="region"
      aria-label="Lembretes de prazo do planejamento"
    >
      <div className="flex items-center gap-3 pb-3 border-b border-rose-200/60">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            overdueCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
          }`}
        >
          {overdueCount > 0 ? (
            <AlertCircle className="w-5 h-5 animate-pulse motion-reduce:animate-none" />
          ) : (
            <CalendarClock className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Planejamento: {alertCards.length}{' '}
            {alertCards.length === 1 ? 'card precisa de atenção' : 'cards precisam de atenção'}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Prazos de cards do planejamento familiar vencidos ou chegando ({WARNING_DAYS} dias).
          </p>
        </div>
        <Link
          to="/planejamento"
          className="ml-auto shrink-0 text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-white/60 transition-colors"
        >
          <span>Ver no Planejamento</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="mt-3.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {alertCards.map(({ card, dueDate, badgeText, severity }) => (
          <Link
            key={card.id}
            to="/planejamento"
            className={`p-3 rounded-xl border bg-white/90 shadow-2xs flex items-start gap-2.5 transition-all hover:shadow-md ${
              severity === 'overdue'
                ? 'border-rose-200 hover:border-rose-300'
                : severity === 'today'
                  ? 'border-amber-300 hover:border-amber-400'
                  : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <KanbanSquare
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                severity === 'overdue' ? 'text-rose-500' : 'text-amber-500'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center ${
                    severity === 'overdue'
                      ? 'bg-rose-100 text-rose-800'
                      : severity === 'today'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {badgeText}
                </span>
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {formatDateBR(dueDate)}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900 line-clamp-1" title={card.title}>
                {card.title}
              </p>
              {card.responsible && (
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  Responsável: {card.responsible}
                </p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
