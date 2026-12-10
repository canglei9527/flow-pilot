const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const STANDARD_KEYS = new Set(['name', 'description', 'license', 'metadata']);
const LEGACY_RELEASE_KEYS = ['version', 'when_to_use'];

function readQuotedString(rawValue, key) {
  if (!rawValue.startsWith('"') || !rawValue.endsWith('"')) {
    throw new Error(`${key} must be a JSON-quoted YAML string`);
  }
  try {
    return JSON.parse(rawValue);
  } catch (error) {
    throw new Error(`${key} is not a valid quoted string: ${error.message}`);
  }
}

// Parse the repository's YAML subset. Legacy release tooling can also read old headers.
export function parseSkillDocument(text, { allowLegacy = true } = {}) {
  if (typeof text !== 'string') throw new TypeError('Skill document must be text');

  const match = text.match(FRONTMATTER);
  if (!match) throw new Error('YAML frontmatter missing');

  const metadata = {};
  let mapping = null;
  for (const [index, line] of match[1].split(/\r?\n/).entries()) {
    if (!line.trim()) continue;

    const nested = /^\s/.test(line);
    if (nested && (!mapping || !/^ {2}\S/.test(line))) {
      throw new Error(`invalid frontmatter indentation on line ${index + 1}`);
    }
    if (!nested) mapping = null;

    const separator = line.indexOf(':');
    if (separator < 1) throw new Error(`frontmatter line ${index + 1} is malformed`);

    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();
    const target = nested ? mapping : metadata;
    if (nested) {
      if (!/^[a-zA-Z0-9][\w-]*$/.test(key)) throw new Error(`invalid metadata key: ${key}`);
      if (Object.hasOwn(target, key)) throw new Error(`duplicate metadata key: ${key}`);
    } else {
      if (!STANDARD_KEYS.has(key) && !(allowLegacy && LEGACY_RELEASE_KEYS.includes(key))) {
        throw new Error(`unsupported frontmatter key: ${key}`);
      }
      if (Object.hasOwn(target, key)) throw new Error(`duplicate frontmatter key: ${key}`);
    }

    if (!nested && key === 'metadata') {
      if (rawValue === '') {
        mapping = {};
        metadata.metadata = mapping;
        continue;
      }
      if (!allowLegacy) throw new Error('metadata must contain a mapping');
    }

    if (!nested && key === 'name') {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawValue)) {
        throw new Error('name must use lower-case hyphen-case');
      }
      metadata.name = rawValue;
      continue;
    }

    const legacyUnquotedVersion = !nested && key === 'version' && !rawValue.startsWith('"');
    const value = legacyUnquotedVersion ? rawValue : readQuotedString(rawValue, key);
    if (key === 'version' && !/^\d+\.\d+\.\d+$/.test(value)) {
      throw new Error('version must be a semver string like "1.2.3"');
    }
    if ((key === 'description' || key === 'when_to_use') && !value.trim()) {
      throw new Error(`${key} must be a non-empty string`);
    }
    target[key] = value;
  }

  for (const key of ['name', 'description']) {
    if (!Object.hasOwn(metadata, key)) throw new Error(`frontmatter ${key} missing`);
  }

  const custom = metadata.metadata;
  if (custom && typeof custom === 'object') {
    if (Object.keys(custom).length === 0) throw new Error('metadata must contain a mapping');
    for (const key of LEGACY_RELEASE_KEYS) {
      if (!Object.hasOwn(custom, key)) continue;
      if (Object.hasOwn(metadata, key)) throw new Error(`duplicate release metadata: ${key}`);
      metadata[key] = custom[key];
    }
  }

  return { metadata, body: text.slice(match[0].length) };
}
