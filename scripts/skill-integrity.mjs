import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const outside = (root, path) => {
  const local = relative(root, path);
  return local === '..' || local.startsWith('..' + sep) || isAbsolute(local);
};

// Historical discovery budget for this repository. Check groups of related
// cues in the client-facing description, leaving routing behavior to evals/.
const discoveryWindow = 249;
const discoveryCues = {
  'ai-project-maintainer': {
    'Chinese maintenance': /维护|修复|修正|排查|调试|诊断|回归|审查|故障|报错|缺陷|修好/,
    'English maintenance': /\b(?:fix(?:es|ing)?|bugs?|debug\w*|troubleshoot\w*|review\w*|diagnos\w*|maintain\w*|maintenance|regressions?)\b/i,
    'continuation': /继续|接续|接着|接手|未完成|续作|收尾|\b(?:resume|continue|unfinished|pick up)\b/i,
    'new project boundary': /独立项目|新建项目|从零|初始化器|\b(?:bootstrapper|standalone|new projects?|from scratch)\b/i
  },
  'ai-project-bootstrapper': {
    'Chinese creation': /创建|新建|搭建|开发|从零|初始化|构建|全新/,
    'English creation': /\b(?:creat(?:e|ing|ion)|build(?:ing)?|scaffold\w*|initiali[sz]\w*|bootstrap\w*|start(?:ing)?)\b/i,
    'existing project boundary': /(?:已有|现有)(?:实现|代码|项目|仓库)|维护者|\b(?:existing|maintainer)\b/i
  }
};

export function inspectSkillDescription(name, description) {
  const prefix = Array.from(description).slice(0, discoveryWindow).join('');
  const missing = Object.entries(discoveryCues[name])
    .filter(([, pattern]) => !pattern.test(prefix))
    .map(([label]) => label);
  return missing.length
    ? [`${name}: missing discovery cues in first ${discoveryWindow} characters: ${missing.join(', ')}`]
    : [];
}

// Follow the runtime documentation graph, including links inside references.
export function inspectSkillReferences(skillRoot, requiredEntryReferences = []) {
  const failures = [];
  const root = realpathSync(skillRoot);
  const entry = join(root, 'SKILL.md');
  const pending = [entry];
  const visited = new Set();
  const entryTargets = new Set();
  while (pending.length) {
    const path = pending.pop();
    if (visited.has(path)) continue;
    visited.add(path);
    const text = readFileSync(path, 'utf8');
    for (const [, raw] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:https?:|mailto:|#)/i.test(raw)) continue;
      const pointer = raw.split('#')[0];
      const target = resolve(dirname(path), pointer);
      if (path === entry) entryTargets.add(target);
      if (outside(root, target)) {
        failures.push(`reference escapes skill: ${pointer}`);
      } else if (!existsSync(target) || !statSync(target).isFile()) {
        failures.push(`missing reference: ${pointer} (from ${relative(root, path)})`);
      } else if (outside(root, realpathSync(target))) {
        failures.push(`reference escapes skill through symlink: ${pointer}`);
      } else if (target.endsWith('.md')) {
        pending.push(realpathSync(target));
      }
    }
  }
  for (const reference of requiredEntryReferences) {
    if (!entryTargets.has(resolve(root, reference))) {
      failures.push(`missing direct link from SKILL.md to ${reference}`);
    }
  }
  return failures;
}

const forbiddenDirectories = new Set(['.zcode', 'node_modules', 'dist', 'build']);
const forbidden = (path) => {
  const parts = path.split('/');
  return parts.some((part) => forbiddenDirectories.has(part)) ||
    ['src', 'assets', 'vendor'].includes(parts[0]) ||
    (parts[0] === '.agents' && parts[1] === 'skills');
};

// Git ignores local-only artifacts, but a force-added ignored file must still fail.
// A source archive has no index or ignore contract, so inspect its actual contents.
export function inspectRepositoryBoundary(root) {
  const options = { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], options);
  if (top.status === 0 && relative(realpathSync(root), realpathSync(top.stdout.trim())) === '') {
    const files = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], options);
    if (files.status !== 0) return ['could not inspect Git repository boundary'];
    return [...new Set(files.stdout.split('\0').filter(Boolean))]
      .filter(forbidden).map((path) => `forbidden repository path: ${path}`);
  }
  const failures = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = join(directory, entry.name);
      const local = relative(root, path).split(sep).join('/');
      if (forbidden(local)) failures.push(`forbidden archive path: ${local}`);
      else if (entry.isDirectory()) walk(path);
    }
  };
  walk(root);
  return failures;
}
