/**
 * Release helper: the plugin follows its own semantic version, so the release
 * tag is always `v<package.json version>`.
 *
 *   node tools/release.mjs --dry-run     # show what would be tagged
 *   node tools/release.mjs               # verify the bundle, then create the tag
 *   node tools/release.mjs --check       # assert tag == v<version> (CI; reads
 *                                        # GITHUB_REF_NAME or --tag=v…)
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const here = import.meta.dirname
const root = path.resolve(here, '..')
const args = process.argv.slice(2)
const checkMode = args.includes('--check')
const dryRun = args.includes('--dry-run')

const problems = []
const fail = message => problems.push(message)

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = manifest.version
const expectedTag = `v${version}`
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u
if (!SEMVER.test(version ?? '')) fail(`package.json version ${JSON.stringify(version)} is not a semantic version`)

// Every release passes the same checks CI runs.
for (const script of ['verify-bundle.mjs', 'check-tools.mjs']) {
  try {
    execFileSync(process.execPath, [path.join(here, script)], { stdio: 'inherit' })
  } catch {
    fail(`${script} failed`)
  }
}

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim()

if (checkMode) {
  const tag = process.env.GITHUB_REF_NAME ?? args.find(argument => argument.startsWith('--tag='))?.slice('--tag='.length)
  if (!tag) fail('pass --tag=v<version> or set GITHUB_REF_NAME when using --check')
  else if (tag !== expectedTag) fail(`tag ${tag} does not match package.json version ${version} (expected ${expectedTag})`)
} else if (problems.length === 0) {
  const dirty = git('status', '--porcelain')
  if (dirty !== '' && !dryRun) fail('working tree is dirty; commit the release files before tagging')

  let existing = ''
  try {
    existing = git('rev-parse', '--verify', '--quiet', `refs/tags/${expectedTag}^{}`)
  } catch {
    existing = ''
  }
  const head = git('rev-parse', 'HEAD')

  if (existing !== '') {
    let released = false
    try {
      git('merge-base', '--is-ancestor', existing, head)
      released = true
    } catch {
      released = false
    }
    if (existing === head) {
      console.log(`release: tag ${expectedTag} already points at HEAD`)
    } else if (released) {
      console.log(`release: ${expectedTag} was already released on ${existing.slice(0, 8)}; bump the version to cut a new release`)
    } else {
      fail(`tag ${expectedTag} exists on ${existing.slice(0, 8)} but is not an ancestor of HEAD ${head.slice(0, 8)}`)
    }
  } else if (dryRun) {
    console.log(`release (dry run): would create ${expectedTag} on ${head.slice(0, 8)}`)
  } else {
    git('tag', '-a', expectedTag, '-m', `${expectedTag} — learning-tutor plugin for DeepSeek Harness`)
    console.log(`release: created ${expectedTag}`)
    console.log('release: publish with')
    console.log('  git push origin release')
    console.log('  git push origin main')
    console.log(`  git push origin ${expectedTag}`)
    console.log('release: then create the GitHub Release with')
    console.log(`  gh release create ${expectedTag} --title ${expectedTag} --generate-notes`)
  }
}

if (problems.length > 0) {
  console.error(`release: ${problems.length} problem(s)`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

if (checkMode) console.log(`release: ok (${expectedTag} matches the packaged version)`)
else console.log(`release: version ${version} (tag ${expectedTag})`)
