import fs from 'node:fs/promises'
import path from 'node:path'

const username = process.env.PROFILE_USERNAME || 'amirtahanemati'
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN_FALLBACK || process.env.GITHUB_TOKEN
const generatedDir = path.resolve('generated')

await fs.mkdir(generatedDir, { recursive: true })

const esc = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;')

const fmt = (n) => new Intl.NumberFormat('en-US').format(Number(n || 0))
const shortDate = (iso) => iso
  ? new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit' }).format(new Date(iso)).toUpperCase()
  : '—'

async function fetchRepos() {
  const repos = []
  for (let page = 1; ; page += 1) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': `${username}-profile`
    }
    if (token) headers.Authorization = `Bearer ${token}`
    const r = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&direction=desc&per_page=100&page=${page}`,
      { headers }
    )
    if (!r.ok) throw new Error(`GitHub REST ${r.status}: ${await r.text()}`)
    const batch = await r.json()
    repos.push(...batch.map(repo => ({
      name: repo.name,
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      fork: Boolean(repo.fork),
      archived: Boolean(repo.archived),
      pushedAt: repo.pushed_at,
      language: repo.language || 'Multi-stack'
    })))
    if (batch.length < 100) break
  }
  return repos.filter(r => !r.fork && !r.archived && r.name !== username)
}

async function fetchContributionStats() {
  if (!token) return { totalContributions: null, commits: null }
  const to = new Date()
  const from = new Date(to)
  from.setUTCFullYear(from.getUTCFullYear() - 1)
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){totalCommitContributions contributionCalendar{totalContributions}}}}`
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile`
    },
    body: JSON.stringify({ query, variables: { login: username, from: from.toISOString(), to: to.toISOString() } })
  })
  if (!r.ok) return { totalContributions: null, commits: null }
  const j = await r.json()
  const c = j.data?.user?.contributionsCollection
  return {
    totalContributions: c?.contributionCalendar?.totalContributions ?? null,
    commits: c?.totalCommitContributions ?? null
  }
}

function generateTelemetryHud(repos, contribution) {
  const totalStars = repos.reduce((s, r) => s + r.stars, 0)
  const latestRepo = repos[0]
  const lastPushText = latestRepo
    ? `LAST PUSH: ${esc(latestRepo.name.slice(0, 24)).toUpperCase()} · ${shortDate(latestRepo.pushedAt)}`
    : 'SYNCED BY GITHUB ACTIONS'

  const metrics = [
    { label: 'PUBLIC REPOS', value: repos.length, accent: '#38F8FF', sub: 'OWNED &amp; ACTIVE' },
    { label: 'TOTAL STARS', value: totalStars, accent: '#A855F7', sub: 'COMMUNITY SIGNAL' },
    { label: '12M ACTIVITY', value: contribution.totalContributions, accent: '#7CFF6B', sub: 'CONTRIBUTIONS' },
    { label: '12M COMMITS', value: contribution.commits, accent: '#38F8FF', sub: 'SHIPPED CODE' }
  ]

  const cells = metrics.map((m, i) => {
    const x = 24 + i * 312
    const valStr = m.value == null ? 'LIVE' : fmt(m.value)
    return `<g transform="translate(${x} 66)">
      <rect width="296" height="118" rx="18" fill="#0B0F1C" stroke="${m.accent}" stroke-opacity="0.26" stroke-width="1.1"/>
      <text x="20" y="28" fill="#64748B" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.6">${m.label}</text>
      <circle cx="272" cy="24" r="3.8" fill="${m.accent}">
        <animate attributeName="opacity" values="0.25;1;0.25" dur="${(1.7 + i * 0.3).toFixed(1)}s" repeatCount="indefinite"/>
      </circle>
      <text x="20" y="76" fill="#F8FAFC" font-family="'Segoe UI', Inter, Arial, sans-serif" font-size="36" font-weight="900" letter-spacing="-1">${valStr}</text>
      <path d="M20 92H276" stroke="#FFFFFF" stroke-opacity="0.06"/>
      <text x="20" y="108" fill="${m.accent}" fill-opacity="0.85" font-family="ui-monospace, Menlo, monospace" font-size="9.5" letter-spacing="1.3">${m.sub}</text>
    </g>`
  }).join('\n    ')

  return `<svg width="1280" height="208" viewBox="0 0 1280 208" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1280" y2="208" gradientUnits="userSpaceOnUse">
      <stop stop-color="#070910"/>
      <stop offset="0.5" stop-color="#0B0E1A"/>
      <stop offset="1" stop-color="#07080F"/>
    </linearGradient>
    <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#38F8FF" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#A855F7" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#7CFF6B" stop-opacity="0"/>
    </linearGradient>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#FFFFFF" fill-opacity="0.06"/>
    </pattern>
    <clipPath id="clip">
      <rect width="1280" height="208" rx="24"/>
    </clipPath>
  </defs>

  <g clip-path="url(#clip)">
    <rect width="1280" height="208" rx="24" fill="url(#bg)"/>
    <rect width="1280" height="208" fill="url(#dots)"/>

    <!-- Header bar -->
    <circle cx="34" cy="34" r="4" fill="#A855F7">
      <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite"/>
    </circle>
    <text x="48" y="38" fill="#E2E8F0" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5" font-weight="700" letter-spacing="2.2">03 // LIVE GITHUB TELEMETRY</text>
    <text x="1254" y="38" text-anchor="end" fill="#94A3B8" font-family="ui-monospace, Menlo, monospace" font-size="10.5" letter-spacing="1.4">${lastPushText}</text>

    ${cells}

    <rect x="-240" y="0" width="200" height="208" fill="url(#sweep)">
      <animate attributeName="x" values="-240;1360" dur="7.2s" repeatCount="indefinite"/>
    </rect>
    <rect x="1" y="1" width="1278" height="206" rx="23" stroke="#FFFFFF" stroke-opacity="0.09"/>
  </g>
</svg>
`
}

const repos = await fetchRepos()
const contribution = await fetchContributionStats()
await fs.writeFile(path.join(generatedDir, 'telemetry-hud.svg'), generateTelemetryHud(repos, contribution))
console.log(`Generated Bento Telemetry HUD for ${username}: ${repos.length} public owned repositories`)
