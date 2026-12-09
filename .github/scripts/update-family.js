const fs = require('fs');

const ORG = 'TashanGKD';
const README_PATH = 'profile/README.md';
const START = '<!-- FAMILY:START -->';
const END = '<!-- FAMILY:END -->';

const FALLBACK_MEMBERS = [
  'AaronGrity', 'Boyuan-Zheng', 'daiduo2', 'FZR95', 'gqy20',
  'HarmonyChen110', 'helix-one', 'Leo4Jose', 'Oops-maker', 'Osgood001',
  'Qingcaiyurouzhou', 'shanshili', 'wanggongjun', 'wyyyoung', 'yrjmdqmmx',
  'Yu-Yang-Li', 'Yuanyuan-Hu0319', 'Zeyi-Lin', 'zhang2023-byte', 'zhexu2024',
];

module.exports = async function updateFamily({ github, core }) {
  let logins = [];
  try {
    const members = await github.paginate(github.rest.orgs.listMembers, {
      org: ORG,
      per_page: 100,
    });
    logins = members.map((member) => member.login);
  } catch (error) {
    core.warning(`members API unavailable (${error.message}), using fallback list`);
  }
  if (logins.length === 0) {
    logins = FALLBACK_MEMBERS;
  }
  logins = [...new Set(logins)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

  const cells = logins.map(
    (login) =>
      `<a href="https://github.com/${login}" title="${login}"><img src="https://github.com/${login}.png?size=64" width="48" height="48" alt="${login}" /></a>`
  );
  const rows = [];
  for (let index = 0; index < cells.length; index += 12) {
    rows.push(cells.slice(index, index + 12).join('\n'));
  }

  const readme = fs.readFileSync(README_PATH, 'utf8');
  const startIndex = readme.indexOf(START);
  const endIndex = readme.indexOf(END);
  if (startIndex === -1 || endIndex === -1) {
    core.setFailed('FAMILY markers not found in profile/README.md');
    return;
  }
  const section = [START, '<!-- 此部分由 GitHub Actions 自动生成，请勿手动编辑 -->', '', '<div align="center">', '', rows.join('\n<br/>\n'), '', '</div>', ''].join('\n');
  fs.writeFileSync(README_PATH, readme.slice(0, startIndex) + section + readme.slice(endIndex));
  core.info(`Family wall updated: ${logins.length} members`);
};
