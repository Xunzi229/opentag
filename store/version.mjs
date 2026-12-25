import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [argument, ...files] = process.argv.slice(2);
if (!argument?.startsWith('--version=') || !files.includes('manifest.json') || !files.includes('store.js')) {
  throw new Error('请通过 store/package.ps1 检查版本');
}

const requested = argument.slice('--version='.length);
const manifest = readFileSync('manifest.json', 'utf8');
const store = readFileSync('store.js', 'utf8');
const notes = readFileSync('store/RELEASE.md', 'utf8');
const fallback = /(const version = .*?\|\| ')[\d.]+(';)/;
const heading = /^# OpenTag [^\r\n]+/;
const stamp = /<!-- package: ([\d.]+) ([a-f0-9]{64}) -->/;
const previous = notes.match(stamp);
if (!fallback.test(store) || !heading.test(notes)) throw new Error('找不到版本字段');

const hash = createHash('sha256');
for (const file of files.sort()) {
  let content = readFileSync(file);
  if (!/\.(png|webp)$/.test(file)) content = content.toString().replaceAll('\r\n', '\n');
  if (file === 'manifest.json') content = JSON.stringify({...JSON.parse(content), version:''});
  if (file === 'store.js') content = content.replace(fallback, "$1$2");
  hash.update(file).update('\0').update(content).update('\0');
}

const digest = hash.digest('hex');
let version = requested || JSON.parse(manifest).version;
if (!requested && previous && version === previous[1] && digest !== previous[2]) {
  const [major, minor, patch, preview = '0'] = version.split('.');
  if (preview === '65535') throw new Error('预览号已达上限，请指定新的正式版本号');
  version = [major, minor, patch, Number(preview) + 1].join('.');
}
if (typeof version !== 'string' || !/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2,3}$/.test(version) ||
    version.split('.').some(part => Number(part) > 65535) || !/[1-9]/.test(version)) {
  throw new Error('版本号须为三段或四段数字，每段为 0–65535，不能全部为零');
}

const title = `# OpenTag ${version}${version.split('.').length === 4 ? ' Preview' : ''} · 发布核对`;
const marker = `<!-- package: ${version} ${digest} -->`;
const nextNotes = notes.replace(heading, previous ? title : title + '\n' + marker)
  .replace(stamp, marker)
  .replace(/(OpenTag(?:-store)?-v)[\d.]+\.zip/g, (_, prefix) => prefix + version + '.zip');
const nextManifest = manifest.replace(/("version"\s*:\s*")[\d.]+"/, (_, prefix) => prefix + version + '"');
if (JSON.parse(nextManifest).version !== version) throw new Error('无法更新 manifest.json');
const nextStore = store.replace(fallback, (_, prefix, suffix) => prefix + version + suffix);
if (manifest !== nextManifest) writeFileSync('manifest.json', nextManifest);
if (store !== nextStore) writeFileSync('store.js', nextStore);
if (notes !== nextNotes) writeFileSync('store/RELEASE.md', nextNotes);
console.log('OpenTag v' + version);
