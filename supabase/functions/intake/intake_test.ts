import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { clip, EMAIL, KINDS, sniff } from './lib.ts'

Deno.test('files are judged by their first bytes', () => {
  const pdf = new TextEncoder().encode('%PDF-1.7 rest')
  assertEquals(KINDS.pdf.test(pdf, 'cv.pdf'), true)
  assertEquals(KINDS.png.test(pdf, 'cv.png'), false)
  const rule = { max: 1024, kinds: ['pdf' as const], bucket: 'b', name: 'resume' }
  assertEquals(sniff({ buf: pdf, size: pdf.length, name: 'cv.pdf' }, rule)?.ext, 'pdf')
  assertThrows(() => sniff({ buf: new Uint8Array([1, 2, 3, 4, 5]), size: 5, name: 'cv.pdf' }, rule))
  assertThrows(() => sniff({ buf: pdf, size: 5000, name: 'cv.pdf' }, rule))
})

Deno.test('fields are trimmed and checked', () => {
  assertEquals(clip('  hi\u0000 there  ', 5), 'hi th')
  assertEquals(EMAIL.test('a@b.co'), true)
  assertEquals(EMAIL.test('not an email'), false)
})
