import { describe, it, expect } from 'vitest'
import { matchAccountFromText } from './account-text-matcher'
import type { Account } from '@/types/database'

function makeAccount(partial: Partial<Account> & { id: string; name: string }): Account {
  return {
    control_id: '',
    type: 'banco',
    color: '#000',
    active: true,
    is_primary: false,
    ...partial,
  } as Account
}

describe('matchAccountFromText', () => {
  const accounts = [
    makeAccount({ id: 'neon-cred', name: 'Neon Fabricio Crédito', type: 'credito' }),
    makeAccount({ id: 'santander-cred', name: 'Santander Crédito', type: 'credito' }),
    makeAccount({ id: 'nubank', name: 'Nubank Fabricio', type: 'credito' }),
    makeAccount({ id: 'inter', name: 'Inter Conjunta', type: 'banco' }),
    makeAccount({ id: 'carteira', name: 'Carteira', type: 'carteira' }),
  ]

  it('encontra a conta pelo nome completo ("Neon Fabricio Crédito")', () => {
    expect(matchAccountFromText('Almoço 45,90 Neon Fabricio Crédito', accounts)?.id).toBe(
      'neon-cred',
    )
  })

  it('encontra a conta por nome parcial sem acento ("Neon Fabricio")', () => {
    expect(matchAccountFromText('mercado 120 neon fabricio', accounts)?.id).toBe('neon-cred')
  })

  it('ignora maiúsculas/minúsculas', () => {
    expect(matchAccountFromText('PAGUEI 30 NEON FABRICIO CREDITO', accounts)?.id).toBe('neon-cred')
  })

  it('encontra outra conta pelo nome ("Santander Crédito")', () => {
    expect(matchAccountFromText('streaming 39,90 santander credito', accounts)?.id).toBe(
      'santander-cred',
    )
  })

  it('não pré-seleciona quando o trecho casa com duas contas igualmente', () => {
    // "credito" isolado não deve apontar para nenhuma conta específica
    expect(matchAccountFromText('lanchonete 20,90 credito', accounts)).toBeNull()
    // "Fabricio" isolado casa com duas contas dele com a mesma pontuação
    expect(matchAccountFromText('almoço fabricio 25', accounts)).toBeNull()
  })

  it('retorna null quando nenhum nome de conta aparece no texto', () => {
    expect(matchAccountFromText('uber 25,50', accounts)).toBeNull()
    expect(matchAccountFromText('', accounts)).toBeNull()
  })

  it('ignora contas inativas', () => {
    const withInactive = [
      makeAccount({ id: 'off', name: 'Neon Fabricio Crédito', active: false }),
      ...accounts,
    ]
    expect(matchAccountFromText('lanche 15 neon fabricio credito', withInactive)?.id).toBe(
      'neon-cred',
    )
  })

  it('não confunde palavra comum do texto com nome de conta muito curto', () => {
    const accountsShort = [makeAccount({ id: 'inter', name: 'Inter', type: 'banco' })]
    // "interior" contém "inter", mas não deve casar
    expect(matchAccountFromText('lavei o interior do carro 50', accountsShort)).toBeNull()
  })
})
