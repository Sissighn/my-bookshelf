import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { webBuild } from '../src/lib/webBuild.js'

const production = new URL('https://my-bookshelf-bxk.pages.dev/')
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId, GITHUB_SHA: commit } = process.env

if (!token || !/^[a-f0-9]{32}$/i.test(accountId ?? '')) {
  throw new Error('Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in GitHub Actions secrets.')
}

const html = await readFile('dist/index.html', 'utf8')
const expected = webBuild(html)
if (!expected) throw new Error('Build dist before deploying.')

const live = await fetch(production, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
const supabaseHost = (page) => page.match(/https:\/\/[a-z0-9]+\.supabase\.co\b/i)?.[0]
if (!live.ok || !supabaseHost(html) || supabaseHost(html) !== supabaseHost(await live.text())) {
  throw new Error('The build must use the same Supabase project as the live app.')
}

let project
for (let page = 1; !project; page++) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects?page=${page}&per_page=10`
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`Could not read the Pages project list (HTTP ${response.status}).`)
  const { result } = await response.json()
  project = result.find((item) => item.subdomain === production.hostname || item.domains?.includes(production.hostname))
  if (result.length < 10) break
}
if (!project?.name || !project.production_branch) throw new Error(`Production project ${production.hostname} could not be found in this account.`)

execFileSync('npx', ['--yes', 'wrangler@4.158.0', 'pages', 'deploy', 'dist', `--project-name=${project.name}`,
  `--branch=${project.production_branch}`, ...(commit ? [`--commit-hash=${commit}`] : [])], { stdio: 'inherit' })

for (let attempt = 0; attempt < 12; attempt++) {
  const response = await fetch(production, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (response?.ok && webBuild(await response.text()) === expected) {
    console.log(`Verified production build at ${production.href}`)
    process.exit(0)
  }
  await wait(5000)
}
throw new Error('Deployment completed, but the new build could not be verified at the production URL.')
