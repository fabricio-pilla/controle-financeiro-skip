/**
 * Tela de Projeção Financeira — analisa os custos reais dos últimos meses e projeta
 * os gastos futuros com base em médias, tendência, recorrências e cenários.
 * Dados vêm do banco real (projection-data.ts) e o cálculo é feito em projection.ts.
 */
import { useState, useEffect, useMemo, useRef } from 'react'
import { useCompany } from '@/contexts/CompanyContext'
import { formatCurrency } from '@/lib/formatters'
import {
  computeProjection,
  SCENARIO_IDS,
  SCENARIO_LABELS,
  DEFAULT_SCENARIO_ADJUSTMENTS,
  type ScenarioId,
  type ScenarioAdjustments,
} from '@/lib/projection'
import {
  toProjectionTxs,
  todayStr,
  readStoredAdjustments,
  writeStoredAdjustments,
} from '@/lib/projection-data'
import { buildIndicatorCards } from '@/lib/projection-indicators'
import { ProjectionMainChart } from '@/components/projection/ProjectionMainChart'
import { ProjectionCategoryChart } from '@/components/projection/ProjectionCategoryChart'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertTriangle,
  BarChart3,
  History,
  Info,
  Loader2,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'

const PERIOD_OPTIONS = [3, 6, 12] as const

export default function ProjectionsPage() {
  const { transactions, loadAllTransactions, isTransactionsLoading, categories } = useCompany()

  const [scenario, setScenario] = useState<ScenarioId>('realista')
  const [historyMonths, setHistoryMonths] = useState<number>(12)
  const [horizonMonths, setHorizonMonths] = useState<number>(6)
  const [categoryFilter, setCategoryFilter] = useState<string>('todas')
  const [adjustments, setAdjustments] = useState<ScenarioAdjustments>(() => readStoredAdjustments())
  const [isLoading, setIsLoading] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const loadRequestedRef = useRef(false)

  // Carrega todos os lançamentos do controle financeiro real (com cache do contexto)
  useEffect(() => {
    if (loadRequestedRef.current) return
    loadRequestedRef.current = true
    let cancelled = false
    setIsLoading(true)
    loadAllTransactions()
      .catch((err) => console.warn('[ProjectionsPage] Erro ao carregar lançamentos:', err))
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
          setHasLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [loadAllTransactions])

  const today = useMemo(() => todayStr(), [])

  // Normaliza os lançamentos reais (despesas com data de compra) para o motor de projeção
  const projectionTxs = useMemo(
    () => toProjectionTxs(transactions, categories),
    [transactions, categories],
  )

  // Filtro de categoria: quando ativo, mantém apenas lançamentos da categoria escolhida
  const filteredTxs = useMemo(() => {
    if (categoryFilter === 'todas') return projectionTxs
    return projectionTxs.filter((t) => t.categoryId === categoryFilter)
  }, [projectionTxs, categoryFilter])

  const result = useMemo(
    () =>
      computeProjection(filteredTxs, {
        today,
        historyMonths,
        horizonMonths,
        scenario,
        adjustments,
      }),
    [filteredTxs, today, historyMonths, horizonMonths, scenario, adjustments],
  )

  const indicators = useMemo(() => buildIndicatorCards(result), [result])

  const activeCategory = useMemo(
    () =>
      categoryFilter === 'todas' ? null : (categories.find((c) => c.id === categoryFilter) ?? null),
    [categoryFilter, categories],
  )

  const expenseCategories = useMemo(
    () =>
      [...categories]
        .filter((c) => c.type === 'despesa')
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [categories],
  )

  const availableCategories = useMemo(() => {
    const ids = new Set(projectionTxs.map((t) => t.categoryId))
    return expenseCategories.filter((c) => ids.has(c.id))
  }, [expenseCategories, projectionTxs])

  const handleAdjustmentChange = (id: ScenarioId, raw: string): void => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return
    const clamped = Math.max(-100, Math.min(300, n))
    const next = { ...adjustments, [id]: clamped }
    setAdjustments(next)
    writeStoredAdjustments(next)
  }

  const handleResetAdjustments = (): void => {
    setAdjustments({ ...DEFAULT_SCENARIO_ADJUSTMENTS })
    writeStoredAdjustments({ ...DEFAULT_SCENARIO_ADJUSTMENTS })
  }

  useEffect(() => {
    document.title = 'Projeção Financeira | Controle Financeiro Pilla'
  }, [])

  const renderIndicatorCard = (card: (typeof indicators)[number]) => {
    const Icon = card.icon
    const isNegativeGrowth =
      card.id === 'growth' && result.growthPct !== null && result.growthPct < 0
    const isPositiveGrowth =
      card.id === 'growth' && result.growthPct !== null && result.growthPct > 0
    return (
      <Card key={card.id} className="border-slate-200 shadow-sm">
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 leading-tight">
              {card.label}
            </p>
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isNegativeGrowth
                  ? 'text-emerald-600'
                  : isPositiveGrowth
                    ? 'text-rose-600'
                    : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`text-lg sm:text-xl font-extrabold tabular-nums ${
              isNegativeGrowth
                ? 'text-emerald-600'
                : isPositiveGrowth
                  ? 'text-rose-600'
                  : 'text-slate-800'
            }`}
            title={card.hint ?? undefined}
          >
            {card.value}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{card.hint}</p>
        </CardContent>
      </Card>
    )
  }

  const scenarioDescription: Record<ScenarioId, string> = {
    otimista: 'Reduz a estimativa variável — gastos abaixo do padrão recente.',
    realista: 'Mantém a estimativa variável conforme o padrão recente.',
    pessimista: 'Aumenta a estimativa variável — folga para imprevistos.',
  }

  const trendIcon =
    result.trend.direction === 'crescimento' ? (
      <TrendingUp className="w-4 h-4 text-rose-600" aria-hidden="true" />
    ) : result.trend.direction === 'redução' ? (
      <TrendingDown className="w-4 h-4 text-emerald-600" aria-hidden="true" />
    ) : (
      <BarChart3 className="w-4 h-4 text-slate-400" aria-hidden="true" />
    )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600" />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Projeção Financeira
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Analisa os custos reais dos últimos meses e projeta os gastos futuros, combinando
            recorrências, compromissos agendados e tendência do histórico.
          </p>
        </div>
      </div>

      {/* Aviso de histórico insuficiente */}
      {!isLoading && hasLoaded && !result.sufficient && (
        <Alert variant="default" className="border-amber-300 bg-amber-50">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <AlertTitle className="text-amber-800">Histórico insuficiente</AlertTitle>
          <AlertDescription className="text-amber-700">
            {result.availableMonths < 3
              ? `Existem apenas ${result.availableMonths} ${result.availableMonths === 1 ? 'mês' : 'meses'} de histórico real. São necessários pelo menos 3 meses completos para gerar uma projeção confiável.`
              : 'Não há histórico suficiente para os filtros escolhidos. Tente ampliar o período histórico ou escolher outra categoria.'}
            {!activeCategory && result.availableMonths < 3 && (
              <p className="mt-1 text-xs text-amber-600">
                Enquanto isso, a média realizada no mês atual é{' '}
                {formatCurrency(result.realizedCurrentMonth)} — valor real, ainda sem projeção.
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Carregando */}
      {isLoading && !hasLoaded && (
        <div className="flex items-center justify-center py-16 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <Loader2 className="w-6 h-6 text-indigo-500 animate-spin mr-2" aria-hidden="true" />
          <span className="text-sm text-slate-500">Carregando lançamentos…</span>
        </div>
      )}

      {/* Filtros */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold text-slate-800">Filtros e cenário</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="filtro-historico" className="text-xs font-semibold text-slate-600">
              Período histórico
            </Label>
            <Select
              value={String(historyMonths)}
              onValueChange={(v) => setHistoryMonths(Number(v))}
            >
              <SelectTrigger id="filtro-historico" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} meses
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filtro-horizonte" className="text-xs font-semibold text-slate-600">
              Horizonte de projeção
            </Label>
            <Select
              value={String(horizonMonths)}
              onValueChange={(v) => setHorizonMonths(Number(v))}
            >
              <SelectTrigger id="filtro-horizonte" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} meses
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="filtro-categoria" className="text-xs font-semibold text-slate-600">
              Categoria
            </Label>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger id="filtro-categoria" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as categorias</SelectItem>
                {availableCategories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">Cenário</Label>
            <div
              role="radiogroup"
              aria-label="Cenário de projeção"
              className="grid grid-cols-3 gap-1.5"
            >
              {SCENARIO_IDS.map((id) => {
                const selected = scenario === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setScenario(id)}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                      selected
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {SCENARIO_LABELS[id]}
                  </button>
                )
              })}
            </div>
            <p className="text-[11px] text-slate-400">{scenarioDescription[scenario]}</p>
          </div>
        </CardContent>
      </Card>

      {/* Indicadores */}
      {result.sufficient && (
        <section aria-label="Indicadores da projeção">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {indicators.map(renderIndicatorCard)}
          </div>
        </section>
      )}

      {/* Gráfico principal */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-500" aria-hidden="true" />
            Histórico × Projeção
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProjectionMainChart result={result} />
        </CardContent>
      </Card>

      {/* Projeção por categoria */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold text-slate-800">Projeção por categoria</CardTitle>
        </CardHeader>
        <CardContent>
          {result.categories.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhuma categoria com valor projetado no horizonte escolhido.
            </p>
          ) : (
            <ProjectionCategoryChart result={result} />
          )}
        </CardContent>
      </Card>

      {/* Premissas */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold text-slate-800">Premissas utilizadas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-slate-500">
            Estas são as regras aplicadas ao cálculo — todas derivadas dos seus dados reais, sem
            valores inventados.
          </p>
          <ul className="space-y-2 text-sm text-slate-700" role="list">
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Realizado considera apenas lançamentos com data até hoje; o mês atual aparece como
                parcial e não entra na média.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Lançamentos futuros já cadastrados entram como “comprometidos” na projeção, e não
                como histórico.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Recorrências ativas são projetadas pela semente (último valor cadastrado), sem
                duplicar ocorrências já lançadas.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Parcelas e lançamentos futuros não entram como histórico — evita distorção por
                compromissos ainda não realizados.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Sazonalidade {result.seasonality.applied ? 'aplicada' : 'não aplicada'} —{' '}
                {result.seasonality.reason}
              </span>
            </li>
            <li className="flex items-start gap-2">
              {trendIcon}
              <span>
                Tendência do período: {result.trend.direction}
                {result.trend.slopePct !== null
                  ? ` (${result.trend.slopePct > 0 ? '+' : ''}${result.trend.slopePct.toLocaleString('pt-BR')}% ao mês, amortecida em 50%)`
                  : ' (sem inclinação mensurável)'}
                .
              </span>
            </li>
            {result.outliers.length > 0 && (
              <li className="flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {result.outliers.length}{' '}
                  {result.outliers.length === 1
                    ? 'mês atípico suavizado'
                    : 'meses atípicos suavizados'}{' '}
                  para não distorcer a média
                  {result.outliers.length === 1 ? '' : 's'} —{' '}
                  {result.outliers
                    .slice(0, 5)
                    .map((o) => `${o.category} (${o.month})`)
                    .join(', ')}
                  {result.outliers.length > 5 ? '…' : ''}.
                </span>
              </li>
            )}
          </ul>

          {/* Premissas editáveis (percentuais de cenário) */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1">
                Percentuais de cenário (premissa editável)
              </p>
              <p className="text-[11px] text-slate-400 mb-3">
                Aplicados somente à parcela estimada (variável) da projeção — valores salvos neste
                navegador. Os campos abaixo são premissas, não resultados.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {SCENARIO_IDS.map((id) => (
                <div key={id} className="space-y-1.5">
                  <Label
                    htmlFor={`premissa-${id}`}
                    className="text-xs font-semibold text-slate-600"
                  >
                    {SCENARIO_LABELS[id]} (%)
                  </Label>
                  <Input
                    id={`premissa-${id}`}
                    type="number"
                    inputMode="numeric"
                    value={adjustments[id]}
                    onChange={(e) => handleAdjustmentChange(id, e.target.value)}
                    min={-100}
                    max={300}
                    className="max-w-[10ch]"
                  />
                  <p className="text-[10px] text-slate-400">Permitido: −100% a +300%</p>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetAdjustments}
              className="gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restaurar percentuais padrão
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
