#!/usr/bin/env node
/**
 * Executable checks for the dsh-learning-tutor Host half. Pure Node, no
 * network: verifies filename sanitization, duplicate ` (2)` naming, version
 * +0.1, revision records, root-resolution priority, and BOM/newline handling.
 *
 * Run from the package root:
 *   node tools/check-tutor.mjs
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  apply,
  applyRevision,
  nextTitle,
  nextVersion,
  normalizeNote,
  readVersion,
  resolveConfig,
  resolveNoteRoot,
  sanitizeFilename,
} from '../index.js'

let failed = 0
const pass = (message) => console.log(`✓ ${message}`)
const fail = (message) => {
  failed += 1
  console.error(`✗ ${message}`)
}
const assert = (cond, message) => (cond ? pass(message) : fail(message))

const tempDirs = []
async function tmp(name) {
  const dir = await mkdtemp(join(tmpdir(), `tutor-${name}-`))
  tempDirs.push(dir)
  return dir
}

/** Capture the three tools registered by `apply` under a fake ctx. */
function captureTools(workspace, notebook, notesDir, review) {
  const tools = {}
  const ctx = {
    get(name) {
      if (name === 'notebook') return notebook
      if (name === 'workingDirectory') {
        return { get: () => workspace, defaultDirectory: workspace }
      }
      return undefined
    },
    tools: { register(definition) { tools[definition.name] = definition } },
  }
  apply(ctx, { notesDir: notesDir ?? '', review: review ?? {} })
  return tools
}

const NOTE = '# 分數除法\n\n'
  + '- 筆記日期：2026/12/12 16:40\n'
  + '- 版本：v1.0\n'
  + '- 程度：國中／數學\n\n'
  + '## 原本的問題\n\n## 修訂紀錄\n'
  + '- v1.0｜2026/12/12 16:40｜建立\n'

console.log('— 檔名 sanitize —')
assert(sanitizeFilename('a/b\\c:d*e?f"g<h>i|j') === 'a-b-c-d-e-f-g-h-i-j', 'forbidden chars → -')
assert(sanitizeFilename('x\u0007y') === 'x-y', 'control chars → -')
assert(sanitizeFilename('note...  ') === 'note', 'trailing dots/spaces trimmed')
assert(sanitizeFilename('a'.repeat(200)).length === 120, 'capped at 120 chars')
assert(sanitizeFilename('   ') === 'untitled', 'empty input falls back')

console.log('— 重名加 (2) —')
assert(nextTitle([], '分數') === '分數', 'no collision keeps title')
assert(nextTitle(['分數'], '分數') === '分數 (2)', 'first collision appends (2)')
assert(nextTitle(['分數', '分數 (2)'], '分數') === '分數 (3)', 'skips to (3)')
assert(nextTitle(['Note'], 'note') === 'note (2)', 'case-insensitive collision')

console.log('— 版本 —')
assert(readVersion('- 版本：v1.0') === 'v1.0', 'reads 版本 field')
assert(readVersion('無版本欄位') === '', 'missing version is empty')
assert(nextVersion('v1.0') === 'v1.1', '+0.1')
assert(nextVersion('1.9') === 'v1.10', 'minor bump, no major rollover')
assert(nextVersion('') === 'v1.0', 'empty → v1.0')
assert(nextVersion('garbage') === 'v1.0', 'invalid → v1.0')

console.log('— 修訂紀錄 —')
{
  const updated = applyRevision(NOTE, 'v1.1', '2026/12/13 09:00', '補充圖解', true)
  assert(readVersion(updated) === 'v1.1', 'version field bumped')
  assert(updated.includes('- v1.1｜2026/12/13 09:00｜補充圖解'), 'revision line added')
  assert(updated.indexOf('v1.1｜') < updated.indexOf('v1.0｜'), 'newest first')
  const fresh = applyRevision(NOTE, 'v1.0', '2026/12/12 16:40', '', false)
  assert((fresh.match(/v1\.0｜/g) || []).length === 1, 'new note keeps single 建立 entry')
}

console.log('— 根目錄優先序 —')
{
  const nb = { rootDir: () => '/nb/root' }
  const a = resolveNoteRoot({ get: (n) => (n === 'notebook' ? nb : undefined) }, { notesDir: '/cfg' }, '/ws')
  assert(a.root === '/nb/root' && a.source === 'notebook', 'notebook service wins')

  const b = resolveNoteRoot({ get: () => undefined }, { notesDir: '/cfg' }, '/ws')
  assert(b.root === '/cfg' && b.source === 'notesDir', 'notesDir fallback')

  const c = resolveNoteRoot({ get: () => undefined }, { notesDir: '' }, '/ws')
  assert(c.root === '/ws' && c.source === 'workspace', 'workspace last resort')

  const emptyRoot = resolveNoteRoot({ get: (n) => (n === 'notebook' ? { rootDir: () => '' } : undefined) }, { notesDir: '/cfg' }, '/ws')
  assert(emptyRoot.root === '/cfg', 'empty notebook root falls through')
}

console.log('— 無 BOM／單一換行與輕度修正 —')
{
  const out = normalizeNote('\uFEFF# 標題\r\n\r\n- 重點\r\n\r\n\r\n', '標題')
  assert(!out.startsWith('\uFEFF'), 'BOM stripped')
  assert(!out.includes('\r'), 'CRLF → LF')
  assert(out.endsWith('\n') && !out.endsWith('\n\n'), 'single trailing newline')

  const noH1 = normalizeNote('## 重點\n', '分數除法')
  assert(noH1.startsWith('# 分數除法\n'), 'missing H1 prepended')

  const twoH1 = normalizeNote('# A\n\n# B\n\n內文\n', 'A')
  assert(twoH1.split('\n').filter((l) => /^# /.test(l)).length === 1, 'unique H1')
  assert(twoH1.includes('## B'), 'extra H1 demoted')

  const skip = normalizeNote('# A\n\n#### deep\n', 'A')
  assert(skip.includes('## deep'), 'heading skip clamped')

  const list = normalizeNote('# A\n\n* a\n* b\n', 'A')
  assert(list.includes('- a\n') && !list.includes('* a\n'), 'list marker * → -')
}

console.log('— save_note 端對端 —')
{
  const ws = await tmp('ws')
  const tools = captureTools(ws, null, '', {})
  const save = tools.save_note

  const first = await save.execute(
    { folder: '學習問答', title: '分數除法', content: NOTE, date: '2026/12/12 16:40' },
    { agent: undefined },
  )
  assert(first.saved === true && first.version === 'v1.0', 'new note → v1.0')
  assert(first.source === 'workspace', 'workspace source reported')
  const f1 = await readFile(first.path, 'utf8')
  assert(!f1.startsWith('\uFEFF'), 'written without BOM')
  assert(f1.endsWith('\n') && !f1.endsWith('\n\n'), 'written with single trailing newline')

  const second = await save.execute(
    { folder: '學習問答', title: '分數除法', content: NOTE, date: '2026/12/13 09:00', revision: '補充圖解' },
    { agent: undefined },
  )
  assert(second.version === 'v1.1', 'same-title update → v1.1')
  const f2 = await readFile(second.path, 'utf8')
  assert(readVersion(f2) === 'v1.1', 'file version bumped')
  assert(f2.includes('- v1.1｜2026/12/13 09:00｜補充圖解'), 'revision line written')
  assert(f2.indexOf('v1.1｜') < f2.indexOf('v1.0｜'), 'revision newest-first in file')

  const third = await save.execute(
    { folder: '學習問答', title: '分數除法', content: NOTE, overwrite: false, date: '2026/12/13 09:01' },
    { agent: undefined },
  )
  assert(third.path.endsWith('分數除法 (2).md'), 'overwrite=false dedupes to (2)')

  const found = await tools.find_note.execute({ folder: '學習問答', title: '分數除法' }, { agent: undefined })
  assert(found.found === true && found.version === 'v1.1', 'find_note reads merged note')
  assert(found.review.mode === 'always' && found.review.maxRounds === 3, 'find_note surfaces review config')
}

console.log('— review.mode 透出給模型 —')
{
  const ws = await tmp('off')
  const tools = captureTools(ws, null, '', { mode: 'off', maxRounds: 1, timeoutMs: 500 })
  const found = await tools.find_note.execute({ folder: '學習問答', title: '任意' }, { agent: undefined })
  assert(found.review.mode === 'off' && found.review.maxRounds === 1 && found.review.timeoutMs === 500, 'off 設定透出')
}

console.log('— 根目錄端對端 —')
{
  const nb = await tmp('nb')
  const cfg = await tmp('cfg')
  const ws = await tmp('ws')

  const withNotebook = captureTools(ws, { rootDir: () => nb }, cfg, {})
  const r1 = await withNotebook.save_note.execute(
    { folder: '學習問答', title: '在筆記本', content: NOTE, date: '2026/12/12 16:40' },
    { agent: undefined },
  )
  assert(r1.source === 'notebook' && r1.path.startsWith(nb), 'notebook root used')

  const withNotesDir = captureTools(ws, null, cfg, {})
  const r2 = await withNotesDir.save_note.execute(
    { folder: '學習問答', title: '在自訂', content: NOTE, date: '2026/12/12 16:40' },
    { agent: undefined },
  )
  assert(r2.source === 'notesDir' && r2.path.startsWith(cfg), 'notesDir root used')
}

console.log('— config 預設 —')
{
  const cfg = resolveConfig({})
  assert(cfg.notesDir === '' && cfg.review.mode === 'always'
    && cfg.review.maxRounds === 3 && cfg.review.timeoutMs === 120000, 'defaults applied')
  const off = resolveConfig({ review: { mode: 'off', maxRounds: 5, timeoutMs: 1 } })
  assert(off.review.mode === 'off' && off.review.maxRounds === 5 && off.review.timeoutMs === 1, 'overrides kept')
  const bad = resolveConfig({ review: { mode: 'off', maxRounds: -1, timeoutMs: 0 } })
  assert(bad.review.maxRounds === 3 && bad.review.timeoutMs === 120000, 'invalid values fall back to defaults')
}

// Clean up temp directories.
await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true }).catch(() => {})))

if (failed) {
  console.error(`\ncheck-tutor: ${failed} failed`)
  process.exit(1)
}
console.log('\ncheck-tutor: ok')
