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
    'continuation': /继续|接续|接着|接手|未完成|续作|收尾|\b(?:resume|continue|unfinished|pick up)\b/i
  },
  'ai-project-bootstrapper': {
    'Chinese creation': /创建|新建|搭建|开发|从零|初始化|构建|全新/,
    'English creation': /\b(?:creat(?:e|ing|ion)|build(?:ing)?|scaffold\w*|initiali[sz]\w*|bootstrap(?:ping)?|start(?:ing)?)\b/i
  }
};

// A second task mentioned as another capability is not a routing boundary.
// Recognize explicit exclusions and handoffs, not arbitrary natural language.
const boundaries = {
  'ai-project-maintainer': {
    label: 'new project boundary',
    task: /独立项目|新建项目|从零|\b(?:standalone|new projects?|from scratch)\b/i,
    recipient: /初始化器|\bbootstrapper\b/i
  },
  'ai-project-bootstrapper': {
    label: 'existing project boundary',
    task: /(?:已有|现有)(?:实现|代码|项目|仓库)|修复|\b(?:existing|bug fixes?)\b/i,
    recipient: /维护者|\bmaintainer\b/i
  }
};
const exclusion = /请勿|切勿|禁止|排除|不(?:要|得|适合|适用|用于|处理|支持|负责|应|做|修复|维护|创建|新建|继续)|\b(?:not(?!\s+(?:only|just)\b)|never|don['’]t|doesn['’]t|avoid|except|excludes?)\b/i;

export function inspectSkillDescription(name, description) {
  const prefix = Array.from(description).slice(0, discoveryWindow).join('');
  const boundary = boundaries[name];
  const uses = [];
  let separated = false;
  for (const sentence of prefix.split(/[。！？.!?；;\r\n]+/)) {
    const denied = sentence.search(exclusion);
    const positive = denied < 0 ? sentence : sentence.slice(0, denied);
    // A following clause may name the correct alternative: “not for X, use Y”.
    const [negative] = sentence.slice(positive.length).split(/[,，]/, 1);
    if (boundary.task.test(negative) && !boundary.recipient.test(negative)) separated = true;
    if (boundary.recipient.test(positive) && boundary.task.test(positive)) {
      separated = true;
      // Preserve the local task in “创建独立应用，已有代码交给维护者”.
      for (const part of positive.split(/[,，]/)) {
        if (!boundary.task.test(part) && !boundary.recipient.test(part)) uses.push(part);
      }
    } else {
      uses.push(positive);
    }
  }
  const missing = Object.entries(discoveryCues[name])
    .filter(([, pattern]) => !uses.some(use => pattern.test(use)))
    .map(([label]) => label);
  if (!separated) missing.push(boundary.label);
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
