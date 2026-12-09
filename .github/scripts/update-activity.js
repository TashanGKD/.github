const fs = require('fs');
const path = require('path');

const ORG = 'TashanGKD';
const README_PATH = 'profile/README.md';
const SVG_PATH = 'profile/assets/activity.svg';
const START = '<!-- ACTIVITY:START -->';
const END = '<!-- ACTIVITY:END -->';
const WEEKS = 52;
const COLORS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];

module.exports = async function updateActivity({ github, core }) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const todayStart = nowSeconds - (nowSeconds % 86400);
  const windowStart = todayStart - (WEEKS * 7 - 1) * 86400;

  const repos = await github.paginate(github.rest.repos.listForOrg, {
    org: ORG,
    type: 'public',
    per_page: 100,
  });

  const dayTotals = new Map();
  let repoCount = 0;
  for (const repo of repos) {
    if (repo.fork || repo.archived) continue;
    let commits = [];
    try {
      commits = await github.paginate(github.rest.repos.listCommits, {
        owner: ORG,
        repo: repo.name,
        since: new Date(windowStart * 1000).toISOString(),
        per_page: 100,
      });
    } catch (error) {
      core.warning(`commits unavailable for ${repo.name}: ${error.message}`);
      continue;
    }
    repoCount += 1;
    for (const commit of commits) {
      const dateStr = commit.commit?.author?.date;
      if (!dateStr) continue;
      const timestamp = Math.floor(Date.parse(dateStr) / 1000);
      const dayStart = timestamp - (timestamp % 86400);
      dayTotals.set(dayStart, (dayTotals.get(dayStart) || 0) + 1);
    }
  }

  const days = [];
  for (let offset = WEEKS * 7 - 1; offset >= 0; offset -= 1) {
    const dayStart = todayStart - offset * 86400;
    days.push({ start: dayStart, count: dayTotals.get(dayStart) || 0 });
  }

  const nonZero = days.map((day) => day.count).filter((count) => count > 0).sort((a, b) => a - b);
  function level(count) {
    if (count === 0 || nonZero.length === 0) return 0;
    const position = nonZero.filter((value) => value <= count).length / nonZero.length;
    if (position <= 0.25) return 1;
    if (position <= 0.5) return 2;
    if (position <= 0.75) return 3;
    return 4;
  }

  const cell = 12;
  const gap = 3;
  const left = 30;
  const top = 20;
  const width = left + WEEKS * (cell + gap);
  const height = top + 7 * (cell + gap) + 4;
  const monthLabels = [];
  let lastMonth = -1;
  const rects = [];
  for (let dayIndex = 0; dayIndex < days.length; dayIndex += 1) {
    const day = days[dayIndex];
    const date = new Date(day.start * 1000);
    const weekIndex = Math.floor(dayIndex / 7);
    const dayOfWeek = dayIndex % 7;
    const month = date.getUTCMonth();
    if (month !== lastMonth && dayOfWeek === 0) {
      monthLabels.push(`<text x="${left + weekIndex * (cell + gap)}" y="12" font-size="10" fill="#57606a">${month + 1}月</text>`);
      lastMonth = month;
    }
    rects.push(`<rect x="${left + weekIndex * (cell + gap)}" y="${top + dayOfWeek * (cell + gap)}" width="${cell}" height="${cell}" rx="2" fill="${COLORS[level(day.count)]}"><title>${date.toISOString().slice(0, 10)} · ${day.count} 次提交</title></rect>`);
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">`,
    `<text x="0" y="${top + 3 * (cell + gap) + 10}" font-size="10" fill="#57606a">周</text>`,
    ...monthLabels,
    ...rects,
    '</svg>',
  ].join('\n');

  fs.mkdirSync(path.dirname(SVG_PATH), { recursive: true });
  fs.writeFileSync(SVG_PATH, svg);

  const readme = fs.readFileSync(README_PATH, 'utf8');
  const startIndex = readme.indexOf(START);
  const endIndex = readme.indexOf(END);
  if (startIndex === -1 || endIndex === -1) {
    core.setFailed('ACTIVITY markers not found in profile/README.md');
    return;
  }
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const section = [
    START,
    '<!-- 此部分由 GitHub Actions 自动生成，请勿手动编辑 -->',
    '',
    '<div align="center">',
    '',
    `<img src="assets/activity.svg" width="800" alt="他山开源活动 · 近 52 周 ${total} 次提交" />`,
    '',
    '</div>',
    '',
  ].join('\n');
  fs.writeFileSync(README_PATH, readme.slice(0, startIndex) + section + readme.slice(endIndex));
  core.info(`Activity graph updated: ${total} commits across ${repoCount} repos`);
};
