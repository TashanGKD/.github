const fs = require('fs');

const ORG = 'TashanGKD';
const README_PATH = 'profile/README.md';
const START = '<!-- CONTRIBUTORS:START -->';
const END = '<!-- CONTRIBUTORS:END -->';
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
      if (AGENT_LOGINS.has(contributor.login.toLowerCase())) continue;
      const existing = totals.get(contributor.login);
      if (existing) {
        existing.contributions += contributor.contributions;
      } else {
        totals.set(contributor.login, {
          login: contributor.login,
          avatarUrl: contributor.avatar_url,
          htmlUrl: contributor.html_url,
          contributions: contributor.contributions,
        });
      }
    }
  }

  const sorted = [...totals.values()].sort((a, b) => b.contributions - a.contributions);
  const cells = sorted.map(
    (person) =>
      `<a href="${person.htmlUrl}" title="${person.login}"><img src="${person.avatarUrl}&s=64" width="48" height="48" alt="${person.login}" /></a>`
  );

  const rows = [];
  for (let index = 0; index < cells.length; index += 12) {
    rows.push(cells.slice(index, index + 12).join('\n'));
  }
  const wall = rows.join('\n<br/>\n');

  const section = [
    START,
    '<!-- 头像墙由 GitHub Actions 汇总组织全部公开仓库的贡献者生成，请勿手动编辑 -->',
    '',
    wall,
    '',
  ].join('\n');

  const readme = fs.readFileSync(README_PATH, 'utf8');
  const startIndex = readme.indexOf(START);
  const endIndex = readme.indexOf(END);
  if (startIndex === -1 || endIndex === -1) {
    core.setFailed('CONTRIBUTORS markers not found in profile/README.md');
    return;
  }
  fs.writeFileSync(README_PATH, readme.slice(0, startIndex) + section + readme.slice(endIndex));
  core.info(`Contributor wall updated: ${sorted.length} people from ${repos.length} repos`);
};
