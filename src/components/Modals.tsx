import { useState, type FormEvent } from 'react';
import { Upload, X, ExternalLink } from 'lucide-react';
import type {
  AssetType,
  PageCategory,
  SpacePageRecord,
  SpaceRecord,
  SpaceType,
  StorageMode,
} from '../types';
import {
  SAP_MODULES,
  sanitizeStringList,
  validateAssetInput,
  validatePageInput,
  validateSpaceInput,
} from '../utils/validation';
import { inferAssetTypeFromFile, resolveVideoEmbed } from '../utils/media';

function ModalFrame({
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} bg-white border border-[#E2E8F0] rounded-xl overflow-hidden max-h-[90vh] flex flex-col`}>
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function CreateSpaceModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: {
    name: string;
    clientName: string;
    description: string;
    spaceType: SpaceType;
    sapModules: string[];
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [description, setDescription] = useState('');
  const [spaceType, setSpaceType] = useState<SpaceType>('client');
  const [selectedModules, setSelectedModules] = useState<string[]>(['S/4HANA', 'MM']);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleModule = (mod: string) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : prev.length < 10 ? [...prev, mod] : prev
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErr = validateSpaceInput({
      name,
      clientName,
      description,
      sapModules: selectedModules,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate({ name, clientName, description, spaceType, sapModules: selectedModules });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create space.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Create dynamic space" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="space-name" className="block text-xs font-medium text-[#0F172A] mb-1">
            Space name
          </label>
          <input
            id="space-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Global Pharma — FI/CO"
            className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="space-type" className="block text-xs font-medium text-[#0F172A] mb-1">
              Workspace type
            </label>
            <select
              id="space-type"
              value={spaceType}
              onChange={(e) => setSpaceType(e.target.value as SpaceType)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="client">Client Space</option>
              <option value="internal">Internal Space</option>
            </select>
          </div>
          <div>
            <label htmlFor="space-client" className="block text-xs font-medium text-[#0F172A] mb-1">
              Client or practice name
            </label>
            <input
              id="space-client"
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g., Global Pharma AG"
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="space-desc" className="block text-xs font-medium text-[#0F172A] mb-1">
            Purpose &amp; scope
          </label>
          <textarea
            id="space-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize training scope, master data objects, and client audiences."
            className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg resize-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-[#0F172A] mb-2">
            SAP modules (select up to 10)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SAP_MODULES.map((mod) => {
              const active = selectedModules.includes(mod);
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => toggleModule(mod)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0F4C81]'
                  }`}
                >
                  {mod}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create space'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function CreatePageModal({
  spaces,
  defaultSpaceId,
  onClose,
  onCreate,
}: {
  spaces: SpaceRecord[];
  defaultSpaceId?: string;
  onClose: () => void;
  onCreate: (data: {
    spaceId: string;
    title: string;
    summary: string;
    category: PageCategory;
    sapModule: string;
    tCodes: string[];
  }) => Promise<void>;
}) {
  const [spaceId, setSpaceId] = useState(defaultSpaceId || spaces[0]?.id || '');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<PageCategory>('training_guide');
  const [sapModule, setSapModule] = useState('MM');
  const [tCodesRaw, setTCodesRaw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const tCodes = sanitizeStringList(tCodesRaw, 10, 24);
    const err = validatePageInput({ title, summary, sapModule, tCodes });
    if (err) {
      setError(err);
      return;
    }
    if (!spaceId) {
      setError('Select a space first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate({ spaceId, title, summary, category, sapModule, tCodes });
      onClose();
    } catch (submitErr) {
      setError(submitErr instanceof Error ? submitErr.message : 'Unable to create page.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Create dynamic page" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="page-space" className="block text-xs font-medium text-[#0F172A] mb-1">
            Target space
          </label>
          <select
            id="page-space"
            value={spaceId}
            onChange={(e) => setSpaceId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          >
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="page-title" className="block text-xs font-medium text-[#0F172A] mb-1">
            Page title
          </label>
          <input
            id="page-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., GL Account Master Data (FS00) SOP"
            className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="page-category" className="block text-xs font-medium text-[#0F172A] mb-1">
              Page type
            </label>
            <select
              id="page-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as PageCategory)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="training_guide">Training Guide</option>
              <option value="master_data">Master Data</option>
              <option value="sop">Standard Operating Procedure</option>
              <option value="video_walkthrough">Video Walkthrough</option>
              <option value="cutover">Cutover Checklist</option>
              <option value="reference">Reference</option>
            </select>
          </div>
          <div>
            <label htmlFor="page-module" className="block text-xs font-medium text-[#0F172A] mb-1">
              SAP module
            </label>
            <select
              id="page-module"
              value={sapModule}
              onChange={(e) => setSapModule(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              {SAP_MODULES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="page-tcodes" className="block text-xs font-medium text-[#0F172A] mb-1">
            Transaction codes (comma-separated)
          </label>
          <input
            id="page-tcodes"
            type="text"
            value={tCodesRaw}
            onChange={(e) => setTCodesRaw(e.target.value)}
            placeholder="e.g., FS00, FSP0, OB13"
            className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg"
          />
        </div>

        <div>
          <label htmlFor="page-summary" className="block text-xs font-medium text-[#0F172A] mb-1">
            Summary
          </label>
          <textarea
            id="page-summary"
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Short overview shown in space index and search results."
            className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg resize-none"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create page'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function UploadAssetModal({
  spaces,
  pages,
  defaultSpaceId,
  defaultPageId,
  onClose,
  onSubmit,
}: {
  spaces: SpaceRecord[];
  pages: SpacePageRecord[];
  defaultSpaceId?: string;
  defaultPageId?: string;
  onClose: () => void;
  onSubmit: (data: {
    spaceId: string;
    pageId: string;
    title: string;
    assetType: AssetType;
    storageMode: StorageMode;
    file?: File;
    externalUrl?: string;
    versionLabel: string;
    sapModule: string;
    changeNote: string;
  }) => Promise<void>;
}) {
  const [spaceId, setSpaceId] = useState(defaultSpaceId || spaces[0]?.id || '');
  const [pageId, setPageId] = useState(defaultPageId || '');
  const [storageMode, setStorageMode] = useState<StorageMode>('upload');
  const [title, setTitle] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('document');
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [sapModule, setSapModule] = useState('MM');
  const [externalUrl, setExternalUrl] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const spacePages = pages.filter((p) => p.spaceId === spaceId);

  const handleFileChange = (selected: File | null) => {
    setFile(selected);
    if (selected) {
      setAssetType(inferAssetTypeFromFile(selected.name, selected.type));
      if (!title.trim()) {
        setTitle(selected.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (storageMode === 'upload' && !file) {
      setError('Select a PDF, Office document, template, or video file to upload.');
      return;
    }
    const err = validateAssetInput({
      title,
      url: externalUrl,
      storageMode,
      versionLabel,
    });
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        spaceId,
        pageId,
        title,
        assetType,
        storageMode,
        file: file || undefined,
        externalUrl: externalUrl.trim(),
        versionLabel,
        sapModule,
        changeNote,
      });
      onClose();
    } catch (submitErr) {
      setError(submitErr instanceof Error ? submitErr.message : 'Unable to save asset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Upload document or video" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          <button
            type="button"
            onClick={() => setStorageMode('upload')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              storageMode === 'upload' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
            }`}
          >
            Upload file
          </button>
          <button
            type="button"
            onClick={() => setStorageMode('external')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              storageMode === 'external' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
            }`}
          >
            Link external URL
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="asset-space" className="block text-xs font-medium text-[#0F172A] mb-1">
              Space
            </label>
            <select
              id="asset-space"
              value={spaceId}
              onChange={(e) => {
                setSpaceId(e.target.value);
                setPageId('');
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="asset-page" className="block text-xs font-medium text-[#0F172A] mb-1">
              Attach to page (optional)
            </label>
            <select
              id="asset-page"
              value={pageId}
              onChange={(e) => setPageId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="">Space library only</option>
              {spacePages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {storageMode === 'upload' ? (
          <div>
            <label
              htmlFor="asset-file"
              className="flex flex-col items-center justify-center border border-dashed border-[#94A3B8] hover:border-[#0F4C81] rounded-lg p-5 bg-[#F8FAFC] cursor-pointer transition-colors"
            >
              <Upload className="w-5 h-5 text-[#0F4C81] mb-1.5" />
              <span className="text-sm font-medium text-[#0F172A]">
                {file ? file.name : 'Choose PDF, DOCX, XLSX, PPTX, CSV, or MP4/WebM'}
              </span>
              <span className="text-xs text-[#64748B] mt-0.5">Maximum file size 100 MB</span>
              <input
                id="asset-file"
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,.mp4,.webm,.mov,.png,.jpg,.jpeg"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>
        ) : (
          <div>
            <label htmlFor="asset-url" className="block text-xs font-medium text-[#0F172A] mb-1">
              Video or document URL (HTTPS)
            </label>
            <input
              id="asset-url"
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://youtu.be/... or SharePoint / MP4 / PDF link"
              className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            />
          </div>
        )}

        <div>
          <label htmlFor="asset-title" className="block text-xs font-medium text-[#0F172A] mb-1">
            Title
          </label>
          <input
            id="asset-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Vendor Master Migration Template"
            className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="asset-type" className="block text-xs font-medium text-[#0F172A] mb-1">
              Asset type
            </label>
            <select
              id="asset-type"
              value={assetType}
              onChange={(e) => setAssetType(e.target.value as AssetType)}
              className="w-full h-10 px-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              <option value="video">Video</option>
              <option value="document">Document</option>
              <option value="template">Template</option>
              <option value="deck">Deck</option>
            </select>
          </div>
          <div>
            <label htmlFor="asset-module" className="block text-xs font-medium text-[#0F172A] mb-1">
              Module
            </label>
            <select
              id="asset-module"
              value={sapModule}
              onChange={(e) => setSapModule(e.target.value)}
              className="w-full h-10 px-2.5 text-sm bg-white border border-[#CBD5E1] rounded-lg"
            >
              {SAP_MODULES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="asset-ver" className="block text-xs font-medium text-[#0F172A] mb-1">
              Version
            </label>
            <input
              id="asset-ver"
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="v1.0"
              className="w-full h-10 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="asset-note" className="block text-xs font-medium text-[#0F172A] mb-1">
            Change summary
          </label>
          <input
            id="asset-note"
            type="text"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="What changed in this revision?"
            className="w-full h-10 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Saving...' : storageMode === 'upload' ? 'Upload asset' : 'Save link'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function VideoPlayerModal({
  title,
  url,
  meta,
  onClose,
}: {
  title: string;
  url: string;
  meta: string;
  onClose: () => void;
}) {
  const info = resolveVideoEmbed(url);
  return (
    <ModalFrame title={title} onClose={onClose} maxWidth="max-w-3xl">
      <p className="text-xs text-[#64748B] mb-3">{meta}</p>
      <div className="aspect-video w-full rounded-lg overflow-hidden bg-[#0F172A] border border-[#E2E8F0]">
        {info.kind === 'direct' && info.embedUrl ? (
          <video controls className="w-full h-full" src={info.embedUrl}>
            Your browser does not support embedded video playback.
          </video>
        ) : (info.kind === 'youtube' || info.kind === 'vimeo') && info.embedUrl ? (
          <iframe
            src={info.embedUrl}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white">
            <p className="text-sm mb-3">This video is hosted externally.</p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66]"
            >
              Open video link
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

export function PublishVersionModal({
  currentLabel,
  onClose,
  onConfirm,
}: {
  currentLabel: string;
  onClose: () => void;
  onConfirm: (bump: 'minor' | 'major', changeNote: string, publishNow: boolean) => Promise<void>;
}) {
  const [bump, setBump] = useState<'minor' | 'major'>('minor');
  const [changeNote, setChangeNote] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onConfirm(bump, changeNote, publishNow);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title={`Save new version (from ${currentLabel})`} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          <button
            type="button"
            onClick={() => setBump('minor')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              bump === 'minor' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
            }`}
          >
            Minor revision
          </button>
          <button
            type="button"
            onClick={() => setBump('major')}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              bump === 'major' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
            }`}
          >
            Major release
          </button>
        </div>

        <div>
          <label htmlFor="ver-changelog" className="block text-xs font-medium text-[#0F172A] mb-1">
            Change note
          </label>
          <textarea
            id="ver-changelog"
            rows={3}
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Describe updates to T-codes, master data fields, or training steps..."
            className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-lg resize-none"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-[#0F172A] cursor-pointer">
          <input
            type="checkbox"
            checked={publishNow}
            onChange={(e) => setPublishNow(e.target.checked)}
            className="w-4 h-4 accent-[#0F4C81]"
          />
          Publish immediately for Client Viewers
        </label>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Saving...' : publishNow ? 'Save & publish' : 'Save draft version'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
