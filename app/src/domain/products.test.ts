import { describe, expect, it } from 'vitest'
import { auditSentence, daysUntil, dueSoon, flagOn, mrr, planMonthly, sortSupport, suggestedHealth, type Subscription, type SupportTicket } from './products'

const sub = (o: Partial<Subscription>): Subscription => ({
  id: 's', customer_id: 'c1', product_id: 'p', plan_id: null, status: 'active', seats: 1, mrr_usd: 100,
  started_on: '2026-01-01', renews_on: null, trial_ends: null, cancelled_on: null, external_ref: '', created_at: '', ...o,
})
const tk = (o: Partial<SupportTicket>): SupportTicket => ({
  id: 't', ref: 1, product_id: 'p', customer_id: 'c1', requester_email: '', subject: 's', body: '', priority: 'normal',
  status: 'open', assignee: null, created_at: '2026-12-01T00:00:00Z', updated_at: '', ...o,
})

describe('products', () => {
  it('counts only paying subscriptions in MRR', () => {
    expect(mrr([sub({ mrr_usd: 100 }), sub({ mrr_usd: 50, status: 'past_due' }), sub({ mrr_usd: 900, status: 'trial' }), sub({ mrr_usd: 70, status: 'cancelled' })])).toBe(150)
  })
  it('spreads yearly plans over twelve months and multiplies seats', () => {
    expect(planMonthly({ price_usd: 1200, billing: 'year' }, 2)).toBe(200)
    expect(planMonthly({ price_usd: 49, billing: 'month' }, 3)).toBe(147)
    expect(planMonthly({ price_usd: 500, billing: 'once' })).toBe(0)
  })
  it('counts days to a date', () => {
    expect(daysUntil('2026-12-20', '2026-12-17')).toBe(3)
    expect(daysUntil('2026-12-10', '2026-12-17')).toBe(-7)
    expect(daysUntil(null, '2026-12-17')).toBeNull()
  })
  it('lists renewals and trial ends due soon, soonest first', () => {
    const list = dueSoon([
      sub({ id: 'a', renews_on: '2027-01-10' }), sub({ id: 'b', status: 'trial', trial_ends: '2026-12-20' }),
      sub({ id: 'c', renews_on: '2027-03-01' }), sub({ id: 'd', renews_on: '2026-12-18', status: 'cancelled' }),
    ], '2026-12-17')
    expect(list.map(s => s.id)).toEqual(['b', 'a'])
  })
  it('reads customer health from money and tickets', () => {
    expect(suggestedHealth('c1', [sub({ status: 'past_due' })], [], '2026-12-17')).toBe('risk')
    expect(suggestedHealth('c1', [sub({})], [tk({ priority: 'urgent' })], '2026-12-17')).toBe('risk')
    expect(suggestedHealth('c1', [sub({ status: 'trial', trial_ends: '2026-12-20' })], [], '2026-12-17')).toBe('watch')
    expect(suggestedHealth('c1', [sub({})], [tk({ priority: 'high', status: 'solved' })], '2026-12-17')).toBe('good')
  })
  it('decides a flag for a customer and plan', () => {
    expect(flagOn({ rollout: 'all', plan_ids: [], customer_ids: [] }, null, null)).toBe(true)
    expect(flagOn({ rollout: 'plans', plan_ids: ['pro'], customer_ids: [] }, 'c1', 'pro')).toBe(true)
    expect(flagOn({ rollout: 'plans', plan_ids: ['pro'], customer_ids: [] }, 'c1', 'basic')).toBe(false)
    expect(flagOn({ rollout: 'customers', plan_ids: [], customer_ids: ['c1'] }, 'c1', null)).toBe(true)
    expect(flagOn({ rollout: 'off', plan_ids: ['pro'], customer_ids: ['c1'] }, 'c1', 'pro')).toBe(false)
  })
  it('puts open urgent tickets first', () => {
    const s = sortSupport([tk({ id: '1', status: 'solved', priority: 'urgent' }), tk({ id: '2', priority: 'low' }), tk({ id: '3', priority: 'urgent' })])
    expect(s.map(t => t.id)).toEqual(['3', '2', '1'])
  })
  it('writes audit actions as sentences', () => {
    expect(auditSentence('subscriptions.update')).toBe('Changed a subscription')
    expect(auditSentence('product_users.suspend')).toBe('Suspended a product user')
    expect(auditSentence('releases.insert')).toBe('Added a release')
  })
})

describe('product teams', () => {
  it('lists the products a person is on, leads first', async () => {
    const { productsOf } = await import('./products')
    const t = (product_id: string, person_id: string, role: 'lead' | 'member') => ({ product_id, person_id, role, added_by: null, added_at: '' })
    expect(productsOf([t('brft', 'a', 'member'), t('mokhtar', 'a', 'lead'), t('quro', 'b', 'lead')], 'a')).toEqual(['mokhtar', 'brft'])
    expect(productsOf([], 'a')).toEqual([])
  })
})
