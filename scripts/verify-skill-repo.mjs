import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSkillDocument } from './skill-frontmatter.mjs';
import { inspectIndex } from './index-health.mjs';
import { inspectRepositoryBoundary, inspectSkillDescription, inspectSkillReferences } from './skill-integrity.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const releaseVersion = '0.4.19';
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};
const readRequired = (relativePath) => {
  const path = join(root, relativePath);
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
};

const required = [
  'README.md',
  'AGENTS.md',
  'ARCHITECTURE.md',
  'BUG_HISTORY.md',
  'ai-context/INDEX.md',
  'AI修Bug提问模板.md',
  'CONTRIBUTING.md',
  'CHANGELOG.md',
  'LICENSE',
  '.gitignore',
  '.gitattributes',
  '.github/workflows/verify.yml',
  '.claude-plugin/marketplace.json',
  '.claude-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  'docs/installation.md',
  'evals/prompts.md',
  'evals/rubric.md',
  'examples/minimal-project/AGENTS.md',
  'examples/minimal-project/ARCHITECTURE.md',
  'examples/minimal-project/BUG_HISTORY.md',
  'examples/minimal-project/AI修Bug提问模板.md',
  'examples/minimal-project/ai-context/INDEX.md',
  'skills/ai-project-maintainer/SKILL.md',
  'skills/ai-project-maintainer/references/fast-path.md',
  'skills/ai-project-maintainer/references/documentation-migration.md',
  'skills/ai-project-maintainer/references/structural-change.md',
  'skills/ai-project-maintainer/references/verification-and-safety.md',
  'skills/ai-project-maintainer/references/requirements-dialogue.md',
  'skills/ai-project-bootstrapper/SKILL.md',
  'skills/ai-project-bootstrapper/references/workflow.md',
  'skills/ai-project-bootstrapper/references/navigation-and-budgets.md',
  'skills/ai-project-bootstrapper/references/verification-and-exceptions.md',
  'skills/ai-project-bootstrapper/references/requirements-dialogue.md',
  'skills/shared/requirements-dialogue.md',
  'docs/history/v2-migration-notes.md',
  'scripts/skill-frontmatter.mjs',
  'scripts/skill-integrity.mjs',
  'scripts/sync-skill-references.mjs',
  'scripts/tests/skill-integrity.test.mjs',
  'scripts/index-health.mjs',
  'scripts/tests/index-health.test.mjs',
  'scripts/tests/skill-frontmatter.test.mjs',
  'scripts/release.mjs',
  'scripts/release-config.mjs',
  'scripts/release-version.mjs',
  'scripts/release-git.mjs',
  'scripts/release-github.mjs',
  'scripts/tests/release.test.mjs',
  'scripts/INDEX.md'
];

for (const file of required) check(existsSync(join(root, file)), `missing ${file}`);

const skillNames = ['ai-project-maintainer', 'ai-project-bootstrapper'];
let bootstrapperBody = '';
for (const name of skillNames) {
  const skillRoot = join(root, 'skills', name);
  const skillPath = join(skillRoot, 'SKILL.md');
  const prefix = `skills/${name}/`;
  const entryReferences = required
    .filter((file) => file.startsWith(`${prefix}references/`))
    .map((file) => file.slice(prefix.length));
  if (!existsSync(skillPath)) continue;

  const text = readFileSync(skillPath, 'utf8');
  try {
    const document = parseSkillDocument(text, { allowLegacy: false });
    if (name === 'ai-project-bootstrapper') bootstrapperBody = document.body;
    check(document.metadata.name === name, `${name}: frontmatter name mismatch`);
    check(document.metadata.version === releaseVersion, `${name}: frontmatter version mismatch`);
    check(document.metadata.description.length <= 1000, `${name}: description exceeds 1000 characters`);
    failures.push(...inspectSkillDescription(name, document.metadata.description));
    check(document.body.length <= 14000, `${name}: SKILL.md body exceeds 14000 characters`);
    check(text.split(/\r?\n/).length <= 200, `${name}: SKILL.md exceeds 200 lines`);

    failures.push(...inspectSkillReferences(skillRoot, entryReferences).map((message) => `${name}: ${message}`));
  } catch (error) {
    failures.push(`${name}: invalid frontmatter (${error.message})`);
  }
}

const parseJson = (relativePath) => {
  try {
    return JSON.parse(readFileSync(join(root, relativePath), 'utf8'));
  } catch (error) {
    failures.push(`${relativePath}: invalid JSON (${error.message})`);
    return null;
  }
};

const marketplace = parseJson('.claude-plugin/marketplace.json');
const claudePlugin = parseJson('.claude-plugin/plugin.json');
const codexPlugin = parseJson('.codex-plugin/plugin.json');
for (const [label, plugin] of [['Claude', claudePlugin], ['Codex', codexPlugin]]) {
  if (!plugin) continue;
  check(plugin.name === 'ai-maintenance-skills', `${label} plugin name mismatch`);
  check(plugin.version === releaseVersion, `${label} plugin version mismatch`);
  check(plugin.license === 'Apache-2.0', `${label} plugin license mismatch`);
  check(plugin.skills === './skills/', `${label} plugin skill path mismatch`);
  check(!Object.hasOwn(plugin, 'hooks'), `${label} plugin unsupported hooks field present`);
  check(plugin.interface?.capabilities?.includes('Read'), `${label} plugin Read capability missing`);
  check(plugin.interface?.capabilities?.includes('Write'), `${label} plugin Write capability missing`);
}
if (marketplace) {
  const entry = marketplace.plugins?.find((plugin) => plugin.name === 'ai-maintenance-skills');
  check(entry, 'Claude marketplace plugin entry missing');
  check(entry?.version === releaseVersion, 'Claude marketplace version mismatch');
}

const readme = readRequired('README.md') ?? '';
const installation = readRequired('docs/installation.md') ?? '';
check(readme.includes('npx skills add https://github.com/canglei9527/ai-maintenance-skills'), 'README install command missing');
check(readme.includes('skills/ai-project-maintainer/SKILL.md'), 'README canonical skill path missing');
check(installation.includes('--skill ai-project-maintainer'), 'single-skill install guidance missing');
check(installation.includes('npx skills add . --list'), 'local discovery verification missing');

const sharedRequirements = readRequired('skills/shared/requirements-dialogue.md') ?? '';
for (const name of skillNames) {
  const copy = readRequired(`skills/${name}/references/requirements-dialogue.md`);
  check(copy?.replaceAll('\r\n', '\n') === sharedRequirements.replaceAll('\r\n', '\n'),
    `${name}: requirements copy missing or out of sync; run node scripts/sync-skill-references.mjs --write`);
}
// Check the selection column of the same table used by the bootstrapper.
// The expectations for natural-language execution live in evals/.
const tierRows = [...bootstrapperBody.matchAll(/^\|[ \t]*`(MICRO|STANDARD|DURABLE)`[ \t]*\|([^|\r\n]+)\|/gm)];
for (const tier of ['MICRO', 'STANDARD', 'DURABLE']) {
  const rows = tierRows.filter(([, label]) => label === tier);
  const selection = tier === 'DURABLE' ? '默认' : '需明确要求';
  check(rows.length === 1 && rows[0][2].trim() === selection,
    `bootstrapper tier table must have one ${tier} row with selection ${selection}`);
}

const evals = readRequired('evals/prompts.md') ?? '';
const caseIds = new Set();
for (const [, id] of evals.matchAll(/^##[ \t]+([1-9]\d*[A-Z]?)\.[ \t]+/gm)) {
  check(!caseIds.has(id), `duplicate evaluation case ID: ${id}`);
  caseIds.add(id);
}
check(caseIds.size > 0, 'evaluation prompts have no case IDs');

const repositoryIndexHealth = inspectIndex(root, {
  currentDate: new Date('2026-08-27T00:00:00Z')
});
check(repositoryIndexHealth.indexes.length === 1, 'repository ai-context index missing');
check(repositoryIndexHealth.formatVersion === '1', 'repository ai-context format metadata missing');
check(!repositoryIndexHealth.statuses.includes('UNRESOLVED'), `repository index has unresolved routes: ${repositoryIndexHealth.unresolved.join(', ')}`);

const exampleIndexHealth = inspectIndex(join(root, 'examples', 'minimal-project'), {
  currentDate: new Date('2026-08-27T00:00:00Z')
});
check(exampleIndexHealth.indexes.length === 1, 'minimal project ai-context index missing');
check(exampleIndexHealth.formatVersion === '1', 'minimal project ai-context format metadata missing');
check(!exampleIndexHealth.statuses.includes('UNRESOLVED'), `minimal project index has unresolved routes: ${exampleIndexHealth.unresolved.join(', ')}`);

failures.push(...inspectRepositoryBoundary(root));
if (existsSync(join(root, 'LICENSE'))) {
  check(statSync(join(root, 'LICENSE')).size > 1000, 'LICENSE is unexpectedly small');
}

if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('PASS AI maintenance skills repository verification');
  console.log(`PASS ${skillNames.length} Skills with strict frontmatter and self-contained references`);
  console.log('PASS runtime context budgets: description <= 1000 chars, body <= 14000 chars, SKILL.md <= 200 lines');
  console.log(`PASS ${required.length} required repository files and plugin version ${releaseVersion}`);
  console.log('PASS references, examples, license, and repository boundaries checked');
  console.log('PASS bootstrapper tier selection table and unique evaluation case IDs');
  console.log('PASS bilingual discovery cues and routing boundaries in Skill descriptions');
}
