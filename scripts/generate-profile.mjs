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
    { label: 'PUBLIC REPOS', value: repos.length, accent: '#38F8FF', sub: 'OWNED &amp; ACTIVE', arc: 120 },
    { label: 'TOTAL STARS', value: totalStars, accent: '#A855F7', sub: 'COMMUNITY SIGNAL', arc: 105 },
    { label: '12M ACTIVITY', value: contribution.totalContributions, accent: '#7CFF6B', sub: 'CONTRIBUTIONS', arc: 132 },
    { label: '12M COMMITS', value: contribution.commits, accent: '#38F8FF', sub: 'SHIPPED CODE', arc: 118 }
  ]

  const cells = metrics.map((m, i) => {
    const x = 24 + i * 312
    const valStr = m.value == null ? 'LIVE' : fmt(m.value)
    return `<g transform="translate(${x} 66)">
      <rect width="296" height="132" rx="20" fill="#0B0F1C" stroke="${m.accent}" stroke-opacity="0.28" stroke-width="1.2"/>
      <text x="20" y="28" fill="#64748B" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10" letter-spacing="1.6">${m.label}</text>
      <text x="20" y="80" fill="#F8FAFC" font-family="'Segoe UI', Inter, Arial, sans-serif" font-size="38" font-weight="900" letter-spacing="-1">${valStr}</text>
      <path d="M20 98H198" stroke="#FFFFFF" stroke-opacity="0.07"/>
      <text x="20" y="116" fill="${m.accent}" fill-opacity="0.9" font-family="ui-monospace, Menlo, monospace" font-size="9.5" letter-spacing="1.3">${m.sub}</text>

      <!-- Animated mini circular HUD gauge -->
      <g transform="translate(246 66)">
        <circle r="28" stroke="#FFFFFF" stroke-opacity="0.07" stroke-width="3.5" fill="none"/>
        <circle r="28" stroke="${m.accent}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${m.arc} 180" fill="none">
          <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="${(7 + i * 1.4).toFixed(1)}s" repeatCount="indefinite"/>
        </circle>
        <circle r="16" stroke="${m.accent}" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="3 5" fill="none">
          <animateTransform attributeName="transform" type="rotate" from="360" to="0" dur="${(5 + i * 0.8).toFixed(1)}s" repeatCount="indefinite"/>
        </circle>
        <circle r="3.8" fill="${m.accent}">
          <animate attributeName="opacity" values="0.3;1;0.3" dur="${(1.6 + i * 0.3).toFixed(1)}s" repeatCount="indefinite"/>
        </circle>
      </g>
    </g>`
  }).join('\n    ')

  return `<svg width="1280" height="224" viewBox="0 0 1280 224" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1280" y2="224" gradientUnits="userSpaceOnUse">
      <stop stop-color="#070910"/>
      <stop offset="0.5" stop-color="#0B0E1A"/>
      <stop offset="1" stop-color="#07080F"/>
    </linearGradient>
    <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#38F8FF" stop-opacity="0"/>
      <stop offset="0.5" stop-color="#A855F7" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#7CFF6B" stop-opacity="0"/>
    </linearGradient>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#FFFFFF" fill-opacity="0.06"/>
    </pattern>
    <clipPath id="clip">
      <rect width="1280" height="224" rx="24"/>
    </clipPath>
  </defs>

  <g clip-path="url(#clip)">
    <rect width="1280" height="224" rx="24" fill="url(#bg)"/>
    <rect width="1280" height="224" fill="url(#dots)"/>

    <!-- Animated subtle live EKG / telemetry wave behind header -->
    <path d="M360 34 H510 L524 22 L538 46 L552 28 L566 34 H780" stroke="#38F8FF" stroke-opacity="0.35" stroke-width="1.4" fill="none" stroke-dasharray="140 280">
      <animate attributeName="stroke-dashoffset" from="420" to="0" dur="3.4s" repeatCount="indefinite"/>
    </path>

    <!-- Header bar -->
    <circle cx="34" cy="34" r="4" fill="#A855F7">
      <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite"/>
    </circle>
    <text x="48" y="38" fill="#E2E8F0" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5" font-weight="700" letter-spacing="2.2">03 // LIVE GITHUB TELEMETRY</text>
    <text x="1254" y="38" text-anchor="end" fill="#94A3B8" font-family="ui-monospace, Menlo, monospace" font-size="10.5" letter-spacing="1.4">${lastPushText}</text>

    ${cells}

    <rect x="-240" y="0" width="200" height="224" fill="url(#sweep)">
      <animate attributeName="x" values="-240;1360" dur="6.8s" repeatCount="indefinite"/>
    </rect>
    <rect x="1" y="1" width="1278" height="222" rx="23" stroke="#FFFFFF" stroke-opacity="0.09"/>
  </g>
</svg>
`
}

const repos = await fetchRepos()
const contribution = await fetchContributionStats()
await fs.writeFile(path.join(generatedDir, 'telemetry-hud.svg'), generateTelemetryHud(repos, contribution))
console.log(`Generated Bento Telemetry HUD for ${username}: ${repos.length} public owned repositories`)
