/**
 * Indicadores (cards) da tela de Projeção Financeira.
 * Recebe o resultado do motor de projeção e devolve os cards formatados.
 * Nada de dados fictícios: todos os valores vêm de ProjectionResult (dados reais do banco).
 */
import type { ProjectionResult } from '@/lib/projection'
import { formatCurrency } from '@/lib/formatters'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'

interface IndicatorCard {
  id: string
  label: string
  value: string
  hint: string | null
  icon: typeof Wallet
}

export function buildIndicatorCards(result: ProjectionResult): IndicatorCard[] {
  const fmt = (v: number | null) => (v === null ? '—' : formatCurrency(v))
  const pct = (v: number | null) =>
    v === null
      ? '—'
      : `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

  return [
    {
      id: 'm3',
      label: 'Média 3 meses',
      value: fmt(result.averages.m3),
      hint: 'Média de despesas dos 3 últimos meses completos',
      icon: Wallet,
    },
    {
      id: 'm6',
      label: 'Média 6 meses',
      value: fmt(result.averages.m6),
      hint: 'Média de despesas dos 6 últimos meses completos',
      icon: Wallet,
    },
    {
      id: 'm12',
      label: 'Média 12 meses',
      value: fmt(result.averages.m12),
      hint: 'Média de despesas dos 12 últimos meses completos',
      icon: Wallet,
    },
    {
      id: 'next',
      label: 'Custo estimado próximo mês',
      value: fmt(result.nextMonth),
      hint: 'Projeção para o próximo mês completo',
      icon: PiggyBank,
    },
    {
      id: 'acc3',
      label: 'Acumulado 3 meses',
      value: fmt(result.accumulated.m3),
      hint: 'Soma da projeção dos próximos 3 meses',
      icon: PiggyBank,
    },
    {
      id: 'acc6',
      label: 'Acumulado 6 meses',
      value: fmt(result.accumulated.m6),
      hint: 'Soma da projeção dos próximos 6 meses',
      icon: PiggyBank,
    },
    {
      id: 'acc12',
      label: 'Acumulado 12 meses',
      value: fmt(result.accumulated.m12),
      hint: 'Soma da projeção dos próximos 12 meses',
      icon: PiggyBank,
    },
    {
      id: 'growth',
      label: 'Variação projetada × média',
      value: pct(result.growthPct),
      hint: 'Comparação da projeção do horizonte com a média do período histórico',
      icon: result.growthPct !== null && result.growthPct < 0 ? TrendingDown : TrendingUp,
    },
  ]
}
