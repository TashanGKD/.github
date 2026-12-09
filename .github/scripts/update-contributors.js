const fs = require('fs');

const ORG = 'TashanGKD';
const README_PATH = 'profile/README.md';
const START = '<!-- CONTRIBUTORS:START -->';
const END = '<!-- CONTRIBUTORS:END -->';
const AGENT_START = '<!-- AGENTS:START -->';
const AGENT_END = '<!-- AGENTS:END -->';
const BOT_PATTERN = /bot$|\[bot\]|^dependabot|^github-actions|^renovate|^actions-user$/i;
const AGENT_LOGINS = new Set([
  'codex',
  'claude',
  'claude-code',
  'qwen',
  'qwen-code',
  'daiduo2',
  'gqy22',
]);

module.exports = async function updateContributors({ github, core }) {
  const repos = await github.paginate(github.rest.repos.listForOrg, {
    org: ORG,
    type: 'public',
    per_page: 100,
  });

  const totals = new Map();
  const agentTotals = new Map();
  for (const repo of repos) {
    if (repo.fork || repo.archived) continue;
    let contributors = [];
    try {
      contributors = await github.paginate(github.rest.repos.listContributors, {
        owner: ORG,
        repo: repo.name,
        per_page: 100,
      });
    } catch (error) {
      core.warning(`skip ${repo.name}: ${error.message}`);
      continue;
    }
    for (const contributor of contributors) {
      if (!contributor.login || contributor.type === 'Bot' || BOT_PATTERN.test(contributor.login)) continue;
      const bucket = AGENT_LOGINS.has(contributor.login.toLowerCase()) ? agentTotals : totals;
      const existing = bucket.get(contributor.login);
      if (existing) {
        existing.contributions += contributor.contributions;
      } else {
        bucket.set(contributor.login, {
          login: contributor.login,
          avatarUrl: contributor.avatar_url,
          htmlUrl: contributor.html_url,
          contributions: contributor.contributions,
        });
      }
    }
  }

  function buildWall(bucket, withCount) {
    const sorted = [...bucket.values()].sort((a, b) => b.contributions - a.contributions);
    const cells = sorted.map((person) => {
      const title = withCount ? `${person.login} · ${person.contributions} 次提交` : person.login;
      return `<a href="${person.htmlUrl}" title="${title}"><img src="${person.avatarUrl}&s=64" width="48" height="48" alt="${person.login}" /></a>`;
    });
    const rows = [];
    for (let index = 0; index < cells.length; index += 12) {
      rows.push(cells.slice(index, index + 12).join('\n'));
    }
    return { wall: rows.join('\n<br/>\n'), count: sorted.length };
  }

  function replaceSection(readme, startMarker, endMarker, body) {
    const startIndex = readme.indexOf(startMarker);
    const endIndex = readme.indexOf(endMarker);
    if (startIndex === -1 || endIndex === -1) {
      core.setFailed(`${startMarker} markers not found in ${README_PATH}`);
      return null;
    }
    const section = [startMarker, '<!-- 此部分由 GitHub Actions 自动生成，请勿手动编辑 -->', '', body, ''].join('\n');
    return readme.slice(0, startIndex) + section + readme.slice(endIndex);
  }

  const humans = buildWall(totals, false);
  const agents = buildWall(agentTotals, true);

  let readme = fs.readFileSync(README_PATH, 'utf8');
  readme = replaceSection(readme, START, END, humans.wall);
  if (readme === null) return;
  readme = replaceSection(readme, AGENT_START, AGENT_END, agents.wall);
  if (readme === null) return;
  fs.writeFileSync(README_PATH, readme);
  core.info(`Contributor walls updated: ${humans.count} humans, ${agents.count} agents from ${repos.length} repos`);
};
