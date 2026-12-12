import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = process.env.GITHUB_USERNAME || "filispeen";
const TOKEN = process.env.GITHUB_TOKEN || "";
const MAX_RELEASES = 4;
const MAX_REPOS = 5;
const RELEASE_SCAN_LIMIT = 12;

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(__dirname, "..", "assets");

const THEMES = {
  dark: {
    bg: "#0d1117",
    panelBg: "#111720",
    rowAlt: "#131a24",
    border: "#263040",
    grid: "#1b2330",
    divider: "#1e2736",
    textPrimary: "#e6edf3",
    textSecondary: "#c9d1d9",
    textMuted: "#8b949e",
    textDim: "#6e7681",
    accent: "#38bdf8",
    status: "#3fb950",
    tagBg: "#132336",
    tagBorder: "#1f4264",
  },
  light: {
    bg: "#f8fafc",
    panelBg: "#ffffff",
    rowAlt: "#f1f5f9",
    border: "#cbd5e1",
    grid: "#e2e8f0",
    divider: "#e2e8f0",
    textPrimary: "#0f172a",
    textSecondary: "#334155",
    textMuted: "#475569",
    textDim: "#64748b",
    accent: "#0284c7",
    status: "#1a7f37",
    tagBg: "#e0f2fe",
    tagBorder: "#bae6fd",
  },
};

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncate(value, maxLen) {
  const str = String(value ?? "");
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

function formatDate(iso) {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

function formatTimestampUtc(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

async function githubFetch(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": `${USERNAME}-profile-activity-generator`,
  };
  if (TOKEN) {
    headers.Authorization = `Bearer ${TOKEN}`;
  }

  const res = await fetch(url, { headers });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status} for ${url}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchActivityData() {
  const repos = await githubFetch(
    `https://api.github.com/users/${encodeURIComponent(USERNAME)}/repos?type=owner&sort=pushed&direction=desc&per_page=100`
  );

  const profileRepo = `${USERNAME}/${USERNAME}`.toLowerCase();
  const filteredRepos = (repos || [])
    .filter(
      (repo) =>
        !repo.fork &&
        !repo.private &&
        !repo.archived &&
        repo.full_name.toLowerCase() !== profileRepo
    )
    .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at));

  const activeRepos = filteredRepos.slice(0, MAX_REPOS).map((repo) => ({
    name: repo.name,
    language: repo.language || "—",
    stars: repo.stargazers_count ?? 0,
    pushedAt: formatDate(repo.pushed_at),
  }));

  const releaseCandidates = filteredRepos.slice(0, RELEASE_SCAN_LIMIT);
  const releaseResults = await Promise.all(
    releaseCandidates.map(async (repo) => {
      const list = await githubFetch(
        `https://api.github.com/repos/${repo.full_name}/releases?per_page=3`
      );
      if (!Array.isArray(list)) return [];
      return list
        .filter((rel) => !rel.draft)
        .map((rel) => ({
          repo: repo.name,
          tag: rel.tag_name || rel.name || "release",
          publishedAt: rel.published_at || rel.created_at,
        }));
    })
  );

  const recentReleases = releaseResults
    .flat()
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
    .slice(0, MAX_RELEASES)
    .map((rel) => ({
      repo: rel.repo,
      tag: rel.tag,
      date: formatDate(rel.publishedAt),
    }));

  return {
    activeRepos,
    recentReleases,
    updatedAt: formatTimestampUtc(new Date()),
  };
}

function renderSvg(data, theme) {
  const width = 840;
  const rowHeight = 26;
  const headerBarHeight = 36;

  const releaseRows = data.recentReleases.length || 1;
  const repoRows = data.activeRepos.length || 1;

  const relTitleY = headerBarHeight + 24;
  const relHeaderY = relTitleY + 20;
  const relLineY = relHeaderY + 8;
  const relRowsStartY = relLineY + 6;
  const relSectionEndY = relRowsStartY + releaseRows * rowHeight;

  const repoTitleY = relSectionEndY + 24;
  const repoHeaderY = repoTitleY + 20;
  const repoLineY = repoHeaderY + 8;
  const repoRowsStartY = repoLineY + 6;
  const totalHeight = repoRowsStartY + repoRows * rowHeight + 16;

  const releaseMarkup =
    data.recentReleases.length > 0
      ? data.recentReleases
          .map((rel, i) => {
            const y = relRowsStartY + i * rowHeight;
            const textY = y + 17;
            const altBg =
              i % 2 === 1
                ? `<rect x="16" y="${y}" width="808" height="${rowHeight}" rx="3" fill="${theme.rowAlt}"/>`
                : "";
            const repoLabel = escapeXml(truncate(rel.repo, 42));
            const tagLabel = escapeXml(truncate(rel.tag, 22));
            const dateLabel = escapeXml(rel.date);

            return [
              altBg,
              `<text x="24" y="${textY}" class="mono" font-size="12" fill="${theme.textPrimary}">${repoLabel}</text>`,
              `<rect x="460" y="${y + 4}" width="${Math.min(180, Math.max(54, tagLabel.length * 7.4 + 16))}" height="18" rx="3" fill="${theme.tagBg}" stroke="${theme.tagBorder}" stroke-width="0.8"/>`,
              `<text x="468" y="${textY - 1}" class="mono" font-size="11" fill="${theme.accent}">${tagLabel}</text>`,
              `<text x="816" y="${textY}" class="mono" font-size="11.5" fill="${theme.textMuted}" text-anchor="end">${dateLabel}</text>`,
            ]
              .filter(Boolean)
              .join("\n  ");
          })
          .join("\n  ")
      : `<text x="24" y="${relRowsStartY + 17}" class="mono" font-size="12" fill="${theme.textDim}">no published releases</text>`;

  const repoMarkup =
    data.activeRepos.length > 0
      ? data.activeRepos
          .map((repo, i) => {
            const y = repoRowsStartY + i * rowHeight;
            const textY = y + 17;
            const altBg =
              i % 2 === 1
                ? `<rect x="16" y="${y}" width="808" height="${rowHeight}" rx="3" fill="${theme.rowAlt}"/>`
                : "";
            const nameLabel = escapeXml(truncate(repo.name, 42));
            const langLabel = escapeXml(truncate(repo.language, 16));
            const starsLabel = escapeXml(`★ ${repo.stars}`);
            const pushedLabel = escapeXml(repo.pushedAt);

            return [
              altBg,
              `<text x="24" y="${textY}" class="mono" font-size="12" fill="${theme.textPrimary}">${nameLabel}</text>`,
              `<text x="460" y="${textY}" class="mono" font-size="11.5" fill="${theme.textSecondary}">${langLabel}</text>`,
              `<text x="670" y="${textY}" class="mono" font-size="11.5" fill="${theme.textMuted}" text-anchor="end">${starsLabel}</text>`,
              `<text x="816" y="${textY}" class="mono" font-size="11.5" fill="${theme.textMuted}" text-anchor="end">${pushedLabel}</text>`,
            ]
              .filter(Boolean)
              .join("\n  ");
          })
          .join("\n  ")
      : `<text x="24" y="${repoRowsStartY + 17}" class="mono" font-size="12" fill="${theme.textDim}">no public repositories found</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" width="${width}" height="${totalHeight}" role="img" aria-label="GitHub activity and recent releases for ${escapeXml(USERNAME)}">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${theme.grid}" stroke-width="0.75"/>
    </pattern>
    <style>
      .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${totalHeight - 1}" rx="8" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1"/>
  <rect x="1" y="${headerBarHeight}" width="${width - 2}" height="${totalHeight - headerBarHeight - 1}" rx="7" fill="url(#grid)" opacity="0.45"/>

  <line x1="1" y1="${headerBarHeight}" x2="${width - 1}" y2="${headerBarHeight}" stroke="${theme.border}" stroke-width="1"/>
  <circle cx="22" cy="18" r="3.5" fill="${theme.status}"/>
  <text x="34" y="22" class="mono" font-size="11" fill="${theme.textMuted}" letter-spacing="0.8">TELEMETRY // GITHUB ACTIVITY</text>
  <text x="816" y="22" class="mono" font-size="10.5" fill="${theme.textDim}" text-anchor="end">UPDATED ${escapeXml(data.updatedAt)}</text>

  <text x="24" y="${relTitleY}" class="mono" font-size="11" font-weight="700" fill="${theme.accent}" letter-spacing="0.8">RECENT RELEASES</text>
  <text x="24" y="${relHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" letter-spacing="0.6">REPOSITORY</text>
  <text x="460" y="${relHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" letter-spacing="0.6">TAG</text>
  <text x="816" y="${relHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" text-anchor="end" letter-spacing="0.6">DATE</text>
  <line x1="16" y1="${relLineY}" x2="824" y2="${relLineY}" stroke="${theme.divider}" stroke-width="1"/>
  ${releaseMarkup}

  <text x="24" y="${repoTitleY}" class="mono" font-size="11" font-weight="700" fill="${theme.accent}" letter-spacing="0.8">ACTIVE REPOSITORIES</text>
  <text x="24" y="${repoHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" letter-spacing="0.6">REPOSITORY</text>
  <text x="460" y="${repoHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" letter-spacing="0.6">LANGUAGE</text>
  <text x="670" y="${repoHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" text-anchor="end" letter-spacing="0.6">STARS</text>
  <text x="816" y="${repoHeaderY}" class="mono" font-size="10" fill="${theme.textDim}" text-anchor="end" letter-spacing="0.6">PUSHED</text>
  <line x1="16" y1="${repoLineY}" x2="824" y2="${repoLineY}" stroke="${theme.divider}" stroke-width="1"/>
  ${repoMarkup}
</svg>
`;
}

async function main() {
  const data = await fetchActivityData();
  mkdirSync(ASSETS_DIR, { recursive: true });

  writeFileSync(resolve(ASSETS_DIR, "activity-dark.svg"), renderSvg(data, THEMES.dark), "utf8");
  writeFileSync(resolve(ASSETS_DIR, "activity-light.svg"), renderSvg(data, THEMES.light), "utf8");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});