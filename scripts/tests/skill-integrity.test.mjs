import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { applyReleaseMetadata, parseVersion, prepareReleaseMetadata, readReleaseMetadata } from '../release-version.mjs';
import { parseSkillDocument } from '../skill-frontmatter.mjs';
import { inspectSkillDescription } from '../skill-integrity.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const skillNames = ['ai-project-maintainer', 'ai-project-bootstrapper'];

function temporaryRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'skill-integrity-'));
  t.after(() => {
    assert.ok(resolve(root).startsWith(resolve(tmpdir()) + sep));
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}

function fixture(t) {
  const root = temporaryRoot(t);
  // Copy only repository inputs; never copy Git state, sessions, or user artifacts.
  const inputs = [
    'README.md', 'AGENTS.md', 'ARCHITECTURE.md', 'BUG_HISTORY.md',
    'AI修Bug提问模板.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'LICENSE', '.gitignore', '.gitattributes',
    '.github', '.claude-plugin', '.codex-plugin', 'ai-context',
    'docs', 'evals', 'examples', 'skills', 'scripts'
  ];
  for (const input of inputs) cpSync(join(repository, input), join(root, input), { recursive: true });
  return root;
}

function verify(root) {
  const result = spawnSync(process.execPath, ['scripts/verify-skill-repo.mjs'], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  return { status: result.status, output: result.stdout + result.stderr };
}

function git(root, ...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
}

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

test('clean source archive passes repository verification', (t) => {
  const result = verify(fixture(t));
  assert.equal(result.status, 0, result.output);
});

test('release metadata updates the Skills and still passes repository verification', async (t) => {
  const root = fixture(t);
  const metadata = await readReleaseMetadata(root);
  const [major, minor, patch] = parseVersion(metadata.version).parts;
  const next = `${major}.${minor}.${patch + 1}`;
  await applyReleaseMetadata(root, prepareReleaseMetadata(metadata, next, 'Release fixture', '2026-12-10'));

  const result = verify(root);
  assert.equal(result.status, 0, result.output);
  assert.equal((await readReleaseMetadata(root)).version, next);
});

test('ignored local sessions are preserved but force-added sessions are rejected', (t) => {
  const root = fixture(t);
  git(root, 'init', '--quiet');
  write(root, '.zcode/session.json', '{"fixture":true}\n');
  write(root, 'node_modules/example/index.js', '// local dependency\n');
  const before = readFileSync(join(root, '.zcode/session.json'), 'utf8');
  const clean = verify(root);
  assert.equal(clean.status, 0, clean.output);
  assert.equal(readFileSync(join(root, '.zcode/session.json'), 'utf8'), before);
  git(root, 'add', '-f', '--', '.zcode/session.json');
  const tracked = verify(root);
  assert.equal(tracked.status, 1);
  assert.match(tracked.output, /forbidden.*\.zcode\/session\.json/);
  assert.equal(readFileSync(join(root, '.zcode/session.json'), 'utf8'), before);
});

test('archives without Git still reject local session directories', (t) => {
  const root = fixture(t);
  write(root, '.zcode/session.json', '{}');
  const result = verify(root);
  assert.equal(result.status, 1);
  assert.match(result.output, /forbidden.*\.zcode/);
});

test('missing LICENSE is reported as a validation failure without a stack trace', (t) => {
  const root = fixture(t);
  rmSync(join(root, 'LICENSE'));
  const result = verify(root);
  assert.equal(result.status, 1);
  assert.match(result.output, /FAIL missing LICENSE/);
  assert.doesNotMatch(result.output, /ENOENT|node:fs|at statSync/);
});

test('missing links in nested runtime references fail verification', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-maintainer/references/fast-path.md';
  write(root, path, readFileSync(join(root, path), 'utf8') + '\n[Missing reference](missing-policy.md)\n');
  const result = verify(root);
  assert.equal(result.status, 1);
  assert.match(result.output, /missing reference.*missing-policy\.md/);
});

test('existing sibling files cannot hide a non-self-contained runtime reference', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-maintainer/SKILL.md';
  write(root, path, readFileSync(join(root, path), 'utf8') + '\n[Outside](../shared/requirements-dialogue.md)\n');
  const result = verify(root);
  assert.equal(result.status, 1);
  assert.match(result.output, /reference escapes skill.*shared/);
});

test('runtime references cannot escape through a directory symlink', (t) => {
  const root = fixture(t);
  const external = temporaryRoot(t);
  write(external, 'policy.md', '# External fixture\n');
  symlinkSync(external, join(root, 'skills/ai-project-maintainer/references/external'), 'junction');
  const path = 'skills/ai-project-maintainer/SKILL.md';
  write(root, path, readFileSync(join(root, path), 'utf8') + '\n[External](references/external/policy.md)\n');
  const result = verify(root);
  assert.equal(result.status, 1);
  assert.match(result.output, /reference escapes skill through symlink/);
});

test('Markdown CRLF is accepted without allowing trailing spaces', (t) => {
  const root = temporaryRoot(t);
  cpSync(join(repository, '.gitattributes'), join(root, '.gitattributes'));
  git(root, 'init', '--quiet');
  write(root, 'README.md', '# Original\r\n');
  git(root, 'add', '--', '.gitattributes', 'README.md');
  write(root, 'README.md', '# Changed\r\n');
  git(root, 'diff', '--check');
  write(root, 'README.md', '# Changed \r\n');
  const result = spawnSync('git', ['diff', '--check'], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /trailing whitespace/);
});

test('version drift is rejected even when both Skills agree with each other', (t) => {
  const root = fixture(t);
  for (const name of skillNames) {
    const path = `skills/${name}/SKILL.md`;
    write(root, path, readFileSync(join(root, path), 'utf8').replace(/^  version:[^\r\n]*/m, '  version: "99.0.0"'));
  }
  const result = verify(root);
  assert.equal(result.status, 1);
  for (const name of skillNames) assert.ok(result.output.includes(`${name}: frontmatter version mismatch`));
});

test('rephrasing Skill instructions does not fail repository integrity checks', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-maintainer/SKILL.md';
  const original = readFileSync(join(root, path), 'utf8');
  // Keep the real header and links. The test owns its prose, so editing the live
  // introduction cannot break the fixture before the verifier even runs.
  const { body } = parseSkillDocument(original);
  const header = original.slice(0, original.length - body.length);
  const links = body.split(/\r?\n/).filter(line => line.includes('](references/'));
  write(root, path, [
    header,
    '# AI 项目维护者',
    '首次报告进度时给出“已触发 ai-project-maintainer”和当前路径。',
    '按用户意图选择 READ_ONLY、NORMAL_CHANGE 或 STRUCTURAL_CHANGE，外部动作单独核对授权。',
    ...links
  ].join('\n'));
  const result = verify(root);
  assert.equal(result.status, 0, result.output);
});

function setDescription(root, name, description) {
  const path = `skills/${name}/SKILL.md`;
  const original = readFileSync(join(root, path), 'utf8');
  const changed = original.replace(/^description:[^\r\n]*/m, () => `description: ${JSON.stringify(description)}`);
  write(root, path, changed);
}

test('allows alternative bilingual discovery cues for both Skills', (t) => {
  const root = fixture(t);
  setDescription(root, 'ai-project-maintainer',
    '排查现有代码并接续未完成的工作。Troubleshoot existing code. Use the bootstrapper for new projects.');
  setDescription(root, 'ai-project-bootstrapper',
    '搭建全新应用。Scaffold a standalone service. Route existing code to the maintainer.');
  const result = verify(root);
  assert.equal(result.status, 0, result.output);
});

test('negating the intended task does not qualify either Skill for discovery', (t) => {
  const root = fixture(t);
  setDescription(root, 'ai-project-maintainer',
    '请勿维护或继续已有项目。Never fix existing projects. Create new standalone projects.');
  setDescription(root, 'ai-project-bootstrapper',
    '不要创建项目。Never build new projects. Fix existing code.');
  const result = verify(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /ai-project-maintainer: missing discovery cues.*Chinese maintenance.*English maintenance/);
  assert.match(result.output, /ai-project-bootstrapper: missing discovery cues.*Chinese creation.*English creation/);
});

test('distinguishes exclusions and handoffs from positive uses within the discovery budget', () => {
  const check = (name, text) => inspectSkillDescription('ai-project-' + name, text);
  for (const [name, valid] of [
    ['maintainer', '无需路径即可修正已有实现并接着做。Review code, not new projects.'],
    ['bootstrapper', '从零搭建独立应用，已有代码交给维护者。Build standalone applications.'],
    ['maintainer', '不用于新建项目。接续排查回归。Diagnose regressions without a file path.'],
    ['bootstrapper', '新建项目。Build from scratch, not for existing code, use the maintainer.'],
    ['bootstrapper', 'Do not modify existing code. 新建独立服务。Create a new service.']
  ]) assert.deepEqual(check(name, valid), [], valid);
  for (const [name, invalid, missing] of [
    ['maintainer', '修复已有代码。请勿继续旧任务。Fix bugs. Not for new projects.', 'continuation'],
    ['bootstrapper', '新建独立服务。Do not create or build new apps. Existing code goes to the maintainer.', 'English creation'],
    ['maintainer', '维护并继续已有工作。Fix bugs. Create new standalone projects too.', 'new project boundary'],
    ['maintainer', '维护并继续已有工作。Fix bugs. Never use the bootstrapper for new projects.', 'new project boundary'],
    ['bootstrapper', '新建独立服务。Build new apps. Route existing code to the bootstrapper.', 'existing project boundary']
  ]) assert.ok(check(name, invalid).some(message => message.includes(missing)), invalid);
});

test('generic descriptions fail even when the body and when_to_use contain discovery cues', (t) => {
  const root = fixture(t);
  for (const name of skillNames) setDescription(root, name, 'Generic.');
  const result = verify(root);
  assert.equal(result.status, 1, result.output);
  for (const name of skillNames) assert.ok(result.output.includes(`${name}: missing discovery cues`), result.output);
});

test('detects a lost continuation cue and a creation cue beyond the discovery window', (t) => {
  const root = fixture(t);
  setDescription(root, 'ai-project-maintainer', '维护现有软件。Fix regressions. Use the bootstrapper for new projects.');
  setDescription(root, 'ai-project-bootstrapper',
    `创建独立项目。已有项目交给维护者。${'说明'.repeat(125)} Build a new application.`);
  const result = verify(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /ai-project-maintainer: missing discovery cues.*continuation/);
  assert.match(result.output, /ai-project-bootstrapper: missing discovery cues.*English creation/);
});

test('an existing reference mentioned without a link is unreachable from the entry point', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-maintainer/SKILL.md';
  const original = readFileSync(join(root, path), 'utf8');
  const withoutLink = original.replaceAll(/\[[^\]\r\n]+\]\(references\/documentation-migration\.md\)/g,
    'documentation-migration.md');
  assert.notEqual(withoutLink, original);
  write(root, path, withoutLink);
  const result = verify(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /missing direct link from SKILL\.md to references\/documentation-migration\.md/);
});

test('rejects an inverted bootstrapper default or a duplicate tier row', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-bootstrapper/SKILL.md';
  const original = readFileSync(join(root, path), 'utf8');
  const standard = /^\| `STANDARD` \| [^\r\n]+/m.exec(original)?.[0];
  const durable = /^\| `DURABLE` \| [^\r\n]+/m.exec(original)?.[0];
  assert.ok(standard && durable);
  for (const change of [
    original.replace(standard, standard.replace('需明确要求', '默认')).replace(durable, durable.replace('默认', '需明确要求')),
    original.replace(durable, `${durable}\n${durable}`)
  ]) {
    assert.notEqual(change, original);
    write(root, path, change);
    const result = verify(root);
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /bootstrapper tier table/);
  }
});

test('rejects evaluation prompts that share a case ID', (t) => {
  const root = fixture(t);
  const path = 'evals/prompts.md';
  const original = readFileSync(join(root, path), 'utf8');
  const duplicate = original.replace(/^## 2\./m, '## 1.');
  assert.notEqual(duplicate, original);
  write(root, path, duplicate);
  const result = verify(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /duplicate evaluation case ID: 1/);
});

test('requirements drift fails without rewriting files, and explicit sync repairs both copies', (t) => {
  const root = fixture(t);
  const path = 'skills/ai-project-maintainer/references/requirements-dialogue.md';
  write(root, path, '# Outdated fixture\n');
  const check = spawnSync(process.execPath, ['scripts/sync-skill-references.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(check.status, 1, check.stdout + check.stderr);
  assert.equal(readFileSync(join(root, path), 'utf8'), '# Outdated fixture\n');
  const invalid = verify(root);
  assert.equal(invalid.status, 1);
  assert.match(invalid.output, /requirements copy missing or out of sync/);
  const sync = spawnSync(process.execPath, ['scripts/sync-skill-references.mjs', '--write'], { cwd: root, encoding: 'utf8' });
  assert.equal(sync.status, 0, sync.stdout + sync.stderr);
  const source = readFileSync(join(root, 'skills/shared/requirements-dialogue.md'), 'utf8');
  for (const name of skillNames) {
    assert.equal(readFileSync(join(root, `skills/${name}/references/requirements-dialogue.md`), 'utf8'), source);
  }
  const valid = verify(root);
  assert.equal(valid.status, 0, valid.output);
});

for (const name of skillNames) {
  test(`${name} keeps every runtime Markdown link after an isolated single-Skill copy`, (t) => {
    const installed = join(temporaryRoot(t), name);
    cpSync(join(repository, 'skills', name), installed, { recursive: true });
    const pending = [join(installed, 'SKILL.md')];
    const visited = new Set();
    while (pending.length) {
      const path = pending.pop();
      if (visited.has(path)) continue;
      visited.add(path);
      for (const [, link] of readFileSync(path, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
        if (/^(?:https?:|#)/i.test(link)) continue;
        const target = resolve(dirname(path), link.split('#')[0]);
        const local = relative(installed, target);
        assert.ok(local !== '..' && !local.startsWith('..' + sep) && !isAbsolute(local), `outside installed Skill: ${link}`);
        assert.ok(existsSync(target), `missing installed reference: ${link}`);
        if (target.endsWith('.md')) pending.push(target);
      }
    }
    assert.ok(visited.size > 1, 'runtime references were actually followed');
  });
}
