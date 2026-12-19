import { unzipSync } from 'fflate';

export type PreviewPart = {
  title: string;
  text?: string;
  paragraphs?: { text: string; images: Blob[] }[];
  rows?: string[][];
  truncated?: boolean;
};

const elements = (parent: Document | Element, name: string) =>
  Array.from(parent.getElementsByTagNameNS('*', name));
const textOf = (el: Element) =>
  elements(el, 't')
    .map((node) => node.textContent || '')
    .join('');
const imagePattern = /^(word|ppt)\/media\/[\w.-]+\.(png|jpe?g)$/i;
const xmlPattern =
  /^(word\/(?:document\.xml|_rels\/document\.xml\.rels)|ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/(?:slide\d+\.xml|_rels\/slide\d+\.xml\.rels))|xl\/(?:workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml))$/;

// Office Open XML is a ZIP archive. Only read local content, never external
// relationship targets, scripts, embedded HTML or formulas.
export function readOffice(data: Uint8Array, ext: string): PreviewPart[] {
  if (data.length < 22) throw Error('Invalid Office archive');
  let remaining = 32 * 1024 * 1024;
  const files = unzipSync(data, {
    filter({ name, originalSize, size }) {
      if (!xmlPattern.test(name) && !imagePattern.test(name)) return false;
      remaining -= Math.max(originalSize, size);
      if (remaining < 0 || originalSize < 0) throw Error('Archive too large');
      return true;
    },
  });
  function xml(path: string) {
    const bytes = files[path];
    if (!bytes || bytes.length > 8 * 1024 * 1024)
      throw Error('Missing or oversized part');
    const source = new TextDecoder().decode(bytes);
    if (/<!DOCTYPE/i.test(source)) throw Error('Unsupported document type');
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length)
      throw Error('Invalid XML');
    return doc;
  }
  function relationships(path: string) {
    const result = new Map<string, string>();
    const rels = path.replace(/([^/]+)$/, '_rels/$1.rels');
    if (files[rels]) {
      for (const rel of elements(xml(rels), 'Relationship')) {
        const target = rel.getAttribute('Target');
        if (!target || rel.getAttribute('TargetMode') === 'External') continue;
        // Resolve relative paths strictly within this archive.
        const absolute = new URL(target, 'https://archive.invalid/' + path);
        if (absolute.origin === 'https://archive.invalid')
          result.set(rel.getAttribute('Id') || '', absolute.pathname.slice(1));
      }
    }
    return result;
  }
  const images = new Map<string, Blob>();
  function documentPart(path: string, title: string): PreviewPart {
    const rels = relationships(path);
    const paragraphs = elements(xml(path), 'p')
      .map((p) => {
        const pictures: Blob[] = [];
        for (const image of elements(p, 'blip')) {
          const target = rels.get(image.getAttribute('r:embed') || '');
          if (!target || !imagePattern.test(target) || !files[target]) continue;
          if (!images.has(target)) {
            const type = /\.png$/i.test(target) ? 'image/png' : 'image/jpeg';
            images.set(target, new Blob([files[target].slice()], { type }));
          }
          pictures.push(images.get(target)!);
        }
        return { text: textOf(p), images: pictures };
      })
      .filter((p) => p.text || p.images.length);
    return { title, paragraphs };
  }
  if (ext === 'docx') return [documentPart('word/document.xml', 'Document')];
  if (ext === 'pptx') {
    const rels = relationships('ppt/presentation.xml');
    const slides = elements(xml('ppt/presentation.xml'), 'sldId')
      .map((slide) => rels.get(slide.getAttribute('r:id') || ''))
      .filter(
        (path): path is string =>
          !!path && /^ppt\/slides\/slide\d+\.xml$/.test(path),
      );
    if (!slides.length) throw Error('No slides');
    return slides.map((path, i) => documentPart(path, 'Slide ' + (i + 1)));
  }
  if (ext !== 'xlsx') throw Error('Unsupported format');
  const shared = files['xl/sharedStrings.xml']
    ? elements(xml('xl/sharedStrings.xml'), 'si').map(textOf)
    : [];
  const rels = relationships('xl/workbook.xml');
  const sheets = elements(xml('xl/workbook.xml'), 'sheet');
  if (!sheets.length) throw Error('No worksheets');
  return sheets.map((sheet, i) => {
    const file =
      rels.get(sheet.getAttribute('r:id') || '') ||
      'xl/worksheets/sheet' + (i + 1) + '.xml';
    const source = elements(xml(file), 'row');
    let truncated = source.length > 500;
    const rows = source.slice(0, 500).map((row) => {
      const cells: string[] = [];
      for (const cell of elements(row, 'c')) {
        const letters = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
        const col = letters
          ? Array.from(letters).reduce(
              (n, s) => n * 26 + s.charCodeAt(0) - 64,
              0,
            ) - 1
          : cells.length;
        if (col >= 64) {
          truncated = true;
          continue;
        }
        while (cells.length < col) cells.push('');
        const value = elements(cell, 'v')[0]?.textContent || '';
        switch (cell.getAttribute('t')) {
          case 's':
            cells[col] = shared[Number(value)] || '';
            break;
          case 'inlineStr':
            cells[col] = textOf(cell);
            break;
          case 'b':
            cells[col] = value === '1' ? 'TRUE' : 'FALSE';
            break;
          default:
            cells[col] = value;
        }
      }
      return cells;
    });
    return {
      title: sheet.getAttribute('name') || 'Sheet ' + (i + 1),
      rows,
      truncated,
    };
  });
}
