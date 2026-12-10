import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSkillDocument } from '../skill-frontmatter.mjs';

const skill = (frontmatter, newline = '\n') =>
  ['---', ...frontmatter, '---', '', '# Test'].join(newline);

test('accepts the repository frontmatter subset and quoted colons', () => {
  const parsed = parseSkillDocument(skill([
    'name: test-skill',
    'description: "Maintain a project: safely."'
  ]));

  assert.deepEqual(parsed.metadata, {
    name: 'test-skill',
    description: 'Maintain a project: safely.'
  });
  assert.match(parsed.body, /^\n# Test/);
});

test('accepts CRLF documents', () => {
  const parsed = parseSkillDocument(skill([
    'name: test-skill',
    'description: "Test description"'
  ], '\r\n'));

  assert.equal(parsed.metadata.name, 'test-skill');
});

test('reads the published metadata mapping and exposes the release fields', () => {
  const parsed = parseSkillDocument(skill([
    'name: test-skill',
    'description: "Maintain a project: safely."',
    'metadata:',
    '  version: "0.4.18"',
    '  when_to_use: "Existing projects"',
    '  author: "Example"'
  ], '\r\n'), { allowLegacy: false });

  assert.deepEqual(parsed.metadata.metadata, {
    version: '0.4.18', when_to_use: 'Existing projects', author: 'Example'
  });
  assert.equal(parsed.metadata.version, '0.4.18');
  assert.equal(parsed.metadata.when_to_use, 'Existing projects');
  assert.equal(parsed.body, '\r\n# Test');
});

test('legacy top-level versions still parse but cannot be used in published Skills', () => {
  const text = skill(['name: test-skill', 'description: "Test"', 'version: 0.4.18']);
  assert.equal(parseSkillDocument(text).metadata.version, '0.4.18');
  assert.throws(() => parseSkillDocument(text, { allowLegacy: false }), /unsupported frontmatter key: version/);
});

test('rejects ambiguous, malformed and non-string nested metadata', () => {
  const text = (...entries) => skill(['name: test-skill', 'description: "Test"', ...entries]);
  assert.throws(() => parseSkillDocument(text(
    'metadata:', '  version: "0.4.18"', 'version: "0.4.18"'
  )), /duplicate release metadata: version/);
  assert.throws(() => parseSkillDocument(text(
    'metadata:', '  version: "0.4.18"', '  version: "0.4.19"'
  )), /duplicate metadata key: version/);
  assert.throws(() => parseSkillDocument(text('  version: "0.4.18"')), /indentation/);
  assert.throws(() => parseSkillDocument(text('metadata:', '    version: "0.4.18"')), /indentation/);
  assert.throws(() => parseSkillDocument(text('metadata:', '  author: true')), /quoted YAML string/);
  assert.throws(() => parseSkillDocument(text('metadata:', '  version: "0.4"')), /semver string/);
  assert.throws(() => parseSkillDocument(text('metadata:')), /metadata must contain a mapping/);
  assert.throws(() => parseSkillDocument(text('metadata: "scalar"'), { allowLegacy: false }), /metadata must contain a mapping/);
});

test('rejects the unquoted colon form that npx skills cannot parse', () => {
  assert.throws(
    () => parseSkillDocument(skill([
      'name: test-skill',
      'description: Maintain a project: safely.'
    ])),
    /JSON-quoted YAML string/
  );
});

test('rejects extra or duplicate metadata', () => {
  assert.throws(
    () => parseSkillDocument(skill([
      'name: test-skill',
      'description: "Test description"',
      'unknown_field: "value"'
    ])),
    /unsupported frontmatter key/
  );
  assert.throws(
    () => parseSkillDocument(skill([
      'name: test-skill',
      'name: duplicate-skill',
      'description: "Test description"'
    ])),
    /duplicate frontmatter key/
  );
});
