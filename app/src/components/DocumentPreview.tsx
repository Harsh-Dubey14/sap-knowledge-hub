import { useEffect, useState } from 'react';
import type { PreviewPart } from '../utils/officePreview';

function EmbeddedImage({ blob }: { blob: Blob }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img src={src} loading="lazy" alt="Embedded document image" />;
}

async function loadDocument(
  url: string,
  ext: string,
  signal: AbortSignal,
): Promise<PreviewPart[]> {
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok)
    throw new Error(
      'Unable to load the file. Refresh the page to check your access.',
    );
  const plain = ['txt', 'md', 'csv'].includes(ext);
  if (
    Number(response.headers.get('content-length')) >
    (plain ? 2 : 32) * 1024 * 1024
  ) {
    await response.body?.cancel();
    throw new Error(
      'This file is too large to preview. Download it to view the original.',
    );
  }
  if (plain) return [{ title: '', text: await response.text() }];
  const { readOffice } = await import('../utils/officePreview');
  const bytes = new Uint8Array(await response.arrayBuffer());
  signal.throwIfAborted();
  try {
    return readOffice(bytes, ext);
  } catch {
    throw new Error(
      'Preview unavailable for this document. Download it to view the original.',
    );
  }
}

export function DocumentPreview({ url, ext }: { url: string; ext: string }) {
  const [parts, setParts] = useState<PreviewPart[]>();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    loadDocument(url, ext, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setParts(result);
      },
      (err) => {
        if (!controller.signal.aborted) setError(err.message);
      },
    );
    return () => controller.abort();
  }, [url, ext]);
  if (error || !parts)
    return <p role="status">{error || 'Loading preview…'}</p>;
  const part = parts[index];
  return (
    <>
      {part.title && (
        <div className="preview-tools">
          {parts.length > 1 ? (
            <select
              aria-label={ext === 'xlsx' ? 'Worksheet' : 'Slide'}
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {parts.map((item, i) => (
                <option key={i} value={i}>
                  {item.title}
                </option>
              ))}
            </select>
          ) : (
            <strong>{part.title}</strong>
          )}
          <span>
            {part.truncated ? 'Partial preview.' : 'Simplified preview.'}{' '}
            Download for original formatting.
          </span>
        </div>
      )}
      <div className="document-content" tabIndex={0} key={index}>
        {part.rows?.length ? (
          <table>
            <tbody>
              {part.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((value, j) => (
                    <td key={j}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : part.paragraphs?.length ? (
          part.paragraphs.map((p, i) => (
            <div key={i} className="document-paragraph">
              {p.text}
              {p.images.map((image, j) => (
                <EmbeddedImage key={j} blob={image} />
              ))}
            </div>
          ))
        ) : (
          <pre>{part.text || 'No text to preview.'}</pre>
        )}
      </div>
    </>
  );
}
