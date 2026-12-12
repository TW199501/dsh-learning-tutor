#!/usr/bin/env node
/** Static checks for the dsh-learning-tutor bundle: manifest, patch, locales, icon. */
import { existsSync, readFileSync } from 'node:fs'

let failed = false
const pass = (message) => console.log(`✓ ${message}`)
const fail = (message) => {
  failed = true
  console.error(`✗ ${message}`)
}

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
manifest.name === 'dsh-learning-tutor' ? pass('package name') : fail(`package name is ${manifest.name}`)
manifest.private === true ? pass('private package') : fail('package must be private')
manifest.type === 'module' ? pass('ESM package') : fail('package type must be module')
manifest.exports?.['.'] === './index.js' ? pass('root export') : fail('root export must be ./index.js')
manifest.dsh?.bundle?.patch === './cordis.patch.yml' ? pass('bundle patch') : fail('dsh.bundle.patch missing')
manifest.files?.includes('index.js') && manifest.files?.includes('cordis.patch.yml')
  ? pass('runtime files listed')
  : fail('files must list index.js and cordis.patch.yml')

existsSync('index.js') ? pass('index.js exists') : fail('index.js missing')

const patch = readFileSync('cordis.patch.yml', 'utf8')
patch.includes("name: 'dsh-learning-tutor'")
  ? pass('patch mounts the bundle package')
  : fail('patch must mount dsh-learning-tutor')
patch.includes('id: preset-learning-tutor')
  ? pass('patch declares the preset row')
  : fail('patch must declare preset-learning-tutor')
patch.includes('name: 學習問答小老師')
  ? pass('preset display name')
  : fail('preset display name missing')

for (const locale of ['en', 'zh', 'zh-TW']) {
  const file = `locale/${locale}.json`
  if (!existsSync(file)) {
    fail(`${file} missing`)
    continue
  }
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    data.meta?.title && data.meta?.description
      ? pass(`${file} metadata`)
      : fail(`${file} needs meta.title and meta.description`)
  } catch (error) {
    fail(`${file} is not valid JSON: ${error.message}`)
  }
}

const icon = readFileSync('icon.svg', 'utf8').trim()
icon.startsWith('<svg') && icon.endsWith('</svg>')
  ? pass('icon.svg is an SVG document')
  : fail('icon.svg must be a complete SVG document')

existsSync('README.md') ? pass('README.md exists') : fail('README.md missing')
existsSync('LICENSE') ? pass('LICENSE exists') : fail('LICENSE missing')

if (failed) {
  console.error('\nverify-bundle: failed')
  process.exit(1)
}
console.log('\nverify-bundle: ok')
