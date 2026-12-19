import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { strToU8, zipSync } from 'fflate';
import { readOffice } from '../app/src/utils/officePreview';

Object.assign(globalThis, { DOMParser });

function archive(parts: Record<string, string>) {
  return zipSync(
    Object.fromEntries(
      Object.entries(parts).map(([key, value]) => [key, strToU8(value)]),
    ),
  );
}

test('Word preview reads paragraphs and local images, ignoring external media', () => {
  const file = archive({
    'word/document.xml':
      '<w:document xmlns:w="word" xmlns:a="drawing" xmlns:r="relationships"><w:p><w:t>Sales </w:t><w:t>Order</w:t><a:blip r:embed="pic"/><a:blip r:embed="remote"/></w:p></w:document>',
    'word/_rels/document.xml.rels':
      '<Relationships><Relationship Id="pic" Target="media/image.png"/><Relationship Id="remote" TargetMode="External" Target="https://example.org/pic.png"/></Relationships>',
    'word/media/image.png': 'picture',
  });
  const [part] = readOffice(file, 'docx');
  assert.equal(part.paragraphs?.[0].text, 'Sales Order');
  assert.equal(part.paragraphs?.[0].images.length, 1);
  assert.equal(part.paragraphs?.[0].images[0].type, 'image/png');
});

test('Excel preview uses shared strings and preserves empty columns', () => {
  const file = archive({
    'xl/workbook.xml':
      '<workbook xmlns:r="relations"><sheets><sheet name="Sales" r:id="details"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships><Relationship Id="details" Target="worksheets/sheet3.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Quantity</t></si></sst>',
    'xl/worksheets/sheet3.xml':
      '<sheet><row><c r="A1" t="s"><v>0</v></c><c r="C1"><v>12</v></c></row></sheet>',
  });
  const [part] = readOffice(file, 'xlsx');
  assert.equal(part.title, 'Sales');
  assert.deepEqual(part.rows, [['Quantity', '', '12']]);
});

test('PowerPoint preview follows presentation order instead of file numbering', () => {
  const file = archive({
    'ppt/presentation.xml':
      '<deck xmlns:r="relations"><sldId r:id="b"/><sldId r:id="a"/></deck>',
    'ppt/_rels/presentation.xml.rels':
      '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>',
    'ppt/slides/slide1.xml': '<slide><p><t>End</t></p></slide>',
    'ppt/slides/slide2.xml': '<slide><p><t>Start</t></p></slide>',
  });
  assert.deepEqual(
    readOffice(file, 'pptx').map((p) => p.paragraphs?.[0].text),
    ['Start', 'End'],
  );
});

test('unsupported documents have a download fallback', () => {
  assert.throws(() => readOffice(new Uint8Array(), 'docx'));
  assert.throws(() =>
    readOffice(
      archive({ 'word/document.xml': '<!DOCTYPE test><test/>' }),
      'docx',
    ),
  );
});
