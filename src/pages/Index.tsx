import React, { useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Wallet, ArrowRight, Loader2 } from 'lucide-react'

export default function Index() {
  const { user, login, isLoading } = useAuth()
  const navigate = useNavigate()

  // Login form state
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)

  // Redirect if already logged in
  if (user && !isLoading) {
    return <Navigate to="/dashboard" replace />
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError('')

    if (!loginEmail.trim() || !loginEmail.includes('@')) {
      setLoginError('Informe um e-mail válido.')
      return
    }
    if (!loginPassword) {
      setLoginError('Informe a senha de acesso.')
      return
    }

    setIsSubmitting(true)
    try {
      await login(loginEmail, loginPassword)
      toast.success('Login realizado com sucesso! Bem-vindo de volta.')
      navigate('/dashboard')
    } catch (err: any) {
      setLoginError(err?.message || 'Falha ao realizar login.')
      toast.error('Não foi possível entrar no sistema.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col justify-center items-center p-6 md:p-12">
      <div className="w-full max-w-md bg-white p-6 sm:p-8 rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100">
        {/* Branding */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-xl shadow-lg shadow-indigo-600/25">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Controle Financeiro Pilla
            </h1>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-2xl font-bold text-slate-900">Controle Financeiro Pilla</h2>
          <p className="text-sm text-slate-500 mt-1">
            Entre com suas credenciais para acessar seus controles financeiros.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          {loginError && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600 font-medium"
            >
              {loginError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-sm font-medium text-slate-700">
              E-mail
            </Label>
            <Input
              id="login-email"
              type="email"
              name="email"
              autoComplete="username"
              placeholder="seu.nome@email.com"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="rounded-xl h-11"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-sm font-medium text-slate-700">
              Senha
            </Label>
            <Input
              id="login-password"
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="rounded-xl h-11"
              required
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl h-12 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-semibold text-base shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Autenticando...</span>
                </>
              ) : (
                <>
                  <span>Entrar no Sistema</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
