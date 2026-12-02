import fs from 'node:fs';

const [operation, argument] = process.argv.slice(2);
const packagePath = 'package.json';
const pagePath = 'dist/index.html';
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));

function versionParts(value) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) {
    throw new Error('Expected a release version in major.minor.patch form.');
  }
  return value.split('.').map(BigInt);
}

function stamp(version) {
  const html = fs.readFileSync(pagePath, 'utf8');
  const marker = /(<small id="plannerVersion" class="plannerVersion">)[^<]*(<\/small>)/;
  if (!marker.test(html)) throw new Error('The footer version marker is missing.');
  fs.writeFileSync(pagePath, html.replace(marker, (_, start, end) => start + version + end));
}

let version = pkg.version;
const parts = versionParts(version);
if (operation === 'bump') {
  const index = ['major', 'minor', 'patch'].indexOf(argument);
  if (index < 0) throw new Error('Choose major, minor, or patch.');
  const baseline = process.argv[4] ? versionParts(process.argv[4]) : parts;
  version = baseline.map((part, i) => i < index ? part : i === index ? part + 1n : 0n).join('.');
  stamp(version);
  pkg.version = version;
  fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
} else if (operation === 'dev') {
  if (!/^[0-9a-f]{7,64}$/i.test(argument || '')) throw new Error('Provide the source commit hash.');
  version += '-dev-' + argument.slice(0, 7).toLowerCase();
  stamp(version);
} else if (operation === 'release') {
  stamp(version);
} else if (operation !== 'read') {
  throw new Error('Use read, release, dev <commit>, or bump <major|minor|patch>.');
}
console.log(version);
