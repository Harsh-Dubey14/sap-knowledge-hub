import { useId, useState, type ReactNode } from 'react';
import { Download, Eye, FileText, Film, X } from 'lucide-react';
import { DocumentPreview } from './DocumentPreview';

type AttachmentProps = {
  name: string;
  url: string;
  video: boolean;
  children?: ReactNode;
};

export function Attachment({ name, url, video, children }: AttachmentProps) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const previewId = useId();
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const Icon = video ? Film : FileText;
  const action = open ? 'Close' : 'View';
  return (
    <div className="attachment">
      <div className="attachment-row">
        <span className={video ? 'file-icon film' : 'file-icon'}>
          <Icon size={19} />
        </span>
        <strong className="file-name">{name}</strong>
        <div className="file-actions">
          <button
            type="button"
            aria-label={action + ' ' + name}
            aria-expanded={open}
            aria-controls={previewId}
            onClick={() => {
              setFailed(false);
              setOpen(!open);
            }}
          >
            {open ? <X size={16} /> : <Eye size={16} />} {action}
          </button>
          <a
            download={name}
            href={url + '&download=1'}
            aria-label={'Download ' + name}
          >
            <Download size={16} /> Download
          </a>
          {children}
        </div>
      </div>
      <div id={previewId} className="file-preview" hidden={!open}>
        {open &&
          (failed ? (
            <p role="status">
              This browser could not display the file. Download it to open it on
              your device.
            </p>
          ) : video ? (
            <video
              controls
              playsInline
              preload="metadata"
              aria-label={name}
              src={url}
              onError={() => setFailed(true)}
            />
          ) : ext === 'pdf' ? (
            <iframe title={name} src={url + '#view=FitH'} />
          ) : ['png', 'jpg', 'jpeg'].includes(ext) ? (
            <img alt={name} src={url} onError={() => setFailed(true)} />
          ) : (
            <DocumentPreview url={url} ext={ext} />
          ))}
      </div>
    </div>
  );
}
