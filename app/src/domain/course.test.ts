// Quasar · designed and built by Haze
import { describe, expect, it } from 'vitest'
import { blankMatches, welcomeCourseBody, welcomeCourseQuiz, type CourseFacts } from './course'

const facts: CourseFacts = {
  shifts: [
    { name: 'Shift A', start: '16:00', end: '01:00', spanMin: 540 },
    { name: 'Shift B', start: '18:00', end: '03:00', spanMin: 540 },
    { name: 'Shift C', start: '20:00', end: '05:00', spanMin: 540 },
  ],
  fullDayMin: 465,
}

describe('the induction course', () => {
  const quiz = welcomeCourseQuiz(facts)
  const all = quiz.chapters.flatMap(c => c.qs)
  it('has nine chapters and 81 questions, as before', () => {
    expect(quiz.chapters).toHaveLength(9)
    expect(all).toHaveLength(81)
  })
  it('every multiple-choice question has its right answer among the options and no duplicates', () => {
    for (const q of all.filter(x => x.a)) {
      expect(q.a![q.c!]).toBeTruthy()
      expect(new Set(q.a).size).toBe(q.a!.length)
    }
  })
  it('reads its numbers from the rules', () => {
    const body = welcomeCourseBody(facts)
    expect(body).toContain('7h 45m')
    expect(body).toContain('40.00 USD each, so 400.00 USD at 10')
    expect(body).not.toMatch(/Time ›|Mission control|Pay ›/)       // the new app's names
  })
  it('accepts typed answers loosely', () => {
    const q = all.find(x => x.blank && x.q.startsWith('A shift is'))!
    expect(blankMatches(q, '9 Hours')).toBe(true)
    expect(blankMatches(q, '8')).toBe(false)
  })
})
