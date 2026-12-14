/**
 * Behaviour checks for the Host tools, with fake services: no DSH runtime is
 * needed. Covers note normalization/versioning, root resolution and fallback,
 * the four review verdicts, and subagent tool gating.
 *
 *   node tools/check-tools.mjs
 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.js'

const failures = []
async function test(name, fn) {
  try {
    await fn()
    console.log(`✓ ${name}`)
  } catch (error) {
    failures.push(`${name}: ${error.message}`)
    console.error(`✗ ${name}`)
    console.error(`  ${error.message}`)
  }
}

const wsRoot = await mkdtemp(join(tmpdir(), 'tutor-ws-'))
const nbRoot = await mkdtemp(join(tmpdir(), 'tutor-nb-'))
const signal = () => new AbortController().signal

let reviewValue = { mdOk: true, factsOk: true, clarityOk: true, mdIssues: [], userQuestions: [], unverified: [] }
let captured = null
const subagents = {
  rootOf: (agent) => agent.root ?? agent,
  resolveMaxDepth: () => 2,
  startActivation: async (spec) => {
    captured = spec
    return { result: Promise.resolve({ stopReason: 'completed', structured: reviewValue }), dispose: async () => {} }
  },
}

function fakeCtx({ notebook = true, subagent = true } = {}) {
  const tools = new Map()
  const options = new Map()
  return {
    tools: {
      register: (definition, registrationOptions) => {
        tools.set(definition.name, definition)
        options.set(definition.name, registrationOptions)
        return () => {}
      },
      restrict: () => () => {},
    },
    get: (key) => {
      if (key === 'workingDirectory') return { get: () => wsRoot, defaultDirectory: wsRoot }
      if (key === 'notebook' && notebook) return { rootDir: () => nbRoot }
      if (key === 'subagents' && subagent) return subagents
      return undefined
    },
    toolsMap: tools,
    optionsMap: options,
  }
}

await test('save_note normalizes title, H1, version and revision history', async () => {
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  const saved = await ctx.toolsMap.get('save_note').execute({
    folder: '學習問答',
    title: '平均速率.md',
    content: '\uFEFF## 白話理解\r\n內容',
  }, {})
  assert.equal(saved.source, 'notebook')
  const text = await readFile(saved.path, 'utf8')
  assert.ok(text.startsWith('# 平均速率\n'), 'H1 must be synthesized from the title')
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'), 'exactly one trailing newline')
  assert.ok(text.includes('版本：v1.0'))
  assert.ok(text.includes('## 修訂紀錄'))
})

await test('find_note returns the stored revision and next revision', async () => {
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  const found = await ctx.toolsMap.get('find_note').execute({ folder: '學習問答', title: '平均速率' }, {})
  assert.equal(found.found, true)
  assert.equal(found.version, 'v1.0')
  assert.equal(found.nextVersion, 'v1.1')
})

await test('find_note falls back to the workspace for pre-Notebook notes', async () => {
  await mkdir(join(wsRoot, '學習問答'), { recursive: true })
  await writeFile(join(wsRoot, '學習問答', '舊筆記.md'), '# 舊\n', 'utf8')
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  const found = await ctx.toolsMap.get('find_note').execute({ folder: '學習問答', title: '舊筆記' }, {})
  assert.equal(found.found, true)
  assert.equal(found.source, 'workspace')
})

await test('review_note passes a valid review to the reviewer preset', async () => {
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  reviewValue = { mdOk: true, factsOk: true, clarityOk: true, mdIssues: [], userQuestions: [], unverified: [] }
  const result = await ctx.toolsMap.get('review_note').execute(
    { question: 'q', draft: '# d\n', sources: '無' },
    { agent: {}, signal: signal() },
  )
  assert.equal(result.verdict, 'pass')
  assert.equal(captured.agentPreset, 'learning-tutor')
  assert.equal(captured.delivery, 'caller')
  assert.equal(captured.maxDepth, 2)
  assert.ok(Array.isArray(captured.prompt) && captured.prompt[0].type === 'text', 'prompt is ContentBlock[]')
  assert.equal(captured.outputSchema.type, 'object')
})

await test('review_note maps fix-format and needs-user', async () => {
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  reviewValue = { ...reviewValue, mdOk: false, mdIssues: ['H2 跳級'], factsOk: true, clarityOk: true }
  assert.equal((await ctx.toolsMap.get('review_note').execute({ question: 'q', draft: '# d\n', sources: '無' }, { agent: {}, signal: signal() })).verdict, 'fix-format')
  reviewValue = { ...reviewValue, mdOk: true, factsOk: false, userQuestions: ['單位換算？'] }
  assert.equal((await ctx.toolsMap.get('review_note').execute({ question: 'q', draft: '# d\n', sources: '無' }, { agent: {}, signal: signal() })).verdict, 'needs-user')
})

await test('review_note reports unavailable without a usable reviewer', async () => {
  const noSub = fakeCtx({ subagent: false })
  apply(noSub, { notesDir: '', review: { timeoutMs: 3000 } })
  assert.equal((await noSub.toolsMap.get('review_note').execute({ question: 'q', draft: '# d\n', sources: '無' }, { agent: {}, signal: signal() })).verdict, 'unavailable')
  const emptyFlags = fakeCtx()
  apply(emptyFlags, { notesDir: '', review: { timeoutMs: 3000 } })
  reviewValue = { mdOk: false, factsOk: true, clarityOk: true, mdIssues: [], userQuestions: [], unverified: [] }
  assert.equal((await emptyFlags.toolsMap.get('review_note').execute({ question: 'q', draft: '# d\n', sources: '無' }, { agent: {}, signal: signal() })).verdict, 'unavailable')
})

await test('subagent gating hides tutor tools for children', async () => {
  const ctx = fakeCtx()
  apply(ctx, { notesDir: '', review: { timeoutMs: 3000 } })
  const parent = {}
  const child = { root: parent }
  for (const name of ['get_current_time', 'find_note', 'save_note', 'review_note']) {
    const options = ctx.optionsMap.get(name)
    assert.ok(options && typeof options.when === 'function', `${name} has when`)
    assert.equal(options.when({ agent: parent }), true, `${name} parent`)
    assert.equal(options.when({ agent: child }), false, `${name} child`)
  }
})

await rm(wsRoot, { recursive: true, force: true })
await rm(nbRoot, { recursive: true, force: true })

if (failures.length > 0) {
  console.error(`\ncheck-tools: ${failures.length} failure(s)`)
  process.exit(1)
}
console.log('\ncheck-tools: ok')
