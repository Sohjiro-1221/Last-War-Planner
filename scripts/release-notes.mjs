import { execFileSync, spawnSync } from 'node:child_process';

const [tag] = process.argv.slice(2);
const { GITHUB_SERVER_URL = 'https://github.com', GITHUB_REPOSITORY } = process.env;
if (!tag || !GITHUB_REPOSITORY) {
  throw new Error('Provide a tag and set GITHUB_REPOSITORY to owner/repository.');
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const commit = git('rev-parse', '--verify', 'refs/tags/' + tag + '^{commit}');
const previous = spawnSync('git', [
  'describe', '--tags', '--first-parent', '--abbrev=0', commit + '^',
], { encoding: 'utf8' });
if (previous.error) throw previous.error;
const range = previous.status === 0 ? 'refs/tags/' + previous.stdout.trim() + '..' + commit : commit;
const log = git('log', '--format=%H%x09%s', range);
const base = GITHUB_SERVER_URL + '/' + GITHUB_REPOSITORY;

if (log) {
  for (const line of log.split('\n')) {
    const [hash, ...subjectParts] = line.split('\t');
    const subject = subjectParts.join(' ').replace(/[\\`*_\[\]<>~]/g, '\\$&');
    console.log('- [`' + hash.slice(0, 7) + '`](' + base + '/commit/' + hash + ')' +
      (subject ? ' ' + subject : ''));
  }
}
