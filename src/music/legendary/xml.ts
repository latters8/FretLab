/**
 * Tiny dependency-free XML reader.
 *
 * The browser has `DOMParser` and Node has none, and the project must run the
 * same importer code in both places, so the legendary library ships its own
 * reader. It covers the subset of XML that MusicXML and Guitar Pro files use:
 * elements, attributes, text nodes, CDATA, comments and self-closing tags.
 */

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      return String.fromCodePoint(parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) return String.fromCodePoint(parseInt(entity.slice(1), 10));
    const known = ENTITIES[entity.toLowerCase()];
    return known ?? match;
  });
}

/** Parse an XML document into a tree. Returns `null` for an empty input. */
export function parseXml(source: string): XmlElement | null {
  const root: XmlElement = { name: '#root', attributes: {}, children: [], text: '' };
  const stack: XmlElement[] = [root];
  let index = 0;

  const length = source.length;
  while (index < length) {
    const open = source.indexOf('<', index);
    if (open === -1) {
      appendText(stack[stack.length - 1], source.slice(index));
      break;
    }
    if (open > index) appendText(stack[stack.length - 1], source.slice(index, open));

    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open);
      index = end === -1 ? length : end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', open)) {
      const end = source.indexOf(']]>', open);
      const body = source.slice(open + 9, end === -1 ? length : end);
      appendText(stack[stack.length - 1], body);
      index = end === -1 ? length : end + 3;
      continue;
    }
    if (source.startsWith('<?', open) || source.startsWith('<!', open)) {
      const end = source.indexOf('>', open);
      index = end === -1 ? length : end + 1;
      continue;
    }
    if (source.startsWith('</', open)) {
      const end = source.indexOf('>', open);
      const name = source.slice(open + 2, end === -1 ? length : end).trim();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].name === name) {
          stack.length = i;
          break;
        }
      }
      index = end === -1 ? length : end + 1;
      continue;
    }

    const end = findTagEnd(source, open);
    const body = source.slice(open + 1, end === -1 ? length : end);
    const selfClosing = body.endsWith('/');
    const cleaned = selfClosing ? body.slice(0, -1) : body;
    const { name, attributes } = parseTag(cleaned);
    const element: XmlElement = { name, attributes, children: [], text: '' };
    stack[stack.length - 1].children.push(element);
    if (!selfClosing) stack.push(element);
    index = end === -1 ? length : end + 1;
  }

  const first = root.children[0];
  return first ?? null;
}

function findTagEnd(source: string, start: number): number {
  let quote: string | null = null;
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '>') return i;
  }
  return -1;
}

function parseTag(body: string): { name: string; attributes: Record<string, string> } {
  const trimmed = body.trim();
  const spaceIndex = trimmed.search(/\s/);
  const name = spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex);
  const attributes: Record<string, string> = {};
  if (spaceIndex === -1) return { name, attributes };

  const attrSource = trimmed.slice(spaceIndex);
  const pattern = /([\w:.-]+)\s*=\s*"([^"]*)"|([\w:.-]+)\s*=\s*'([^']*)'/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(attrSource)) !== null) {
    const key = match[1] ?? match[3];
    const value = match[2] ?? match[4] ?? '';
    attributes[key] = decodeEntities(value);
  }
  return { name, attributes };
}

function appendText(element: XmlElement, raw: string): void {
  if (!raw) return;
  element.text += decodeEntities(raw);
}

/** Direct children with the given tag name. */
export function childrenNamed(element: XmlElement, name: string): XmlElement[] {
  return element.children.filter((child) => child.name === name);
}

/** First direct child with the given tag name. */
export function childNamed(element: XmlElement, name: string): XmlElement | undefined {
  return element.children.find((child) => child.name === name);
}

/** Trimmed text of the first direct child with the given tag name. */
export function childText(element: XmlElement, name: string): string | undefined {
  const child = childNamed(element, name);
  if (!child) return undefined;
  const value = child.text.trim();
  return value.length > 0 ? value : undefined;
}

/** Numeric text of the first direct child with the given tag name. */
export function childNumber(element: XmlElement, name: string): number | undefined {
  const raw = childText(element, name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}
