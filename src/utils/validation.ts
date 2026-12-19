// Verbatim validation bounds synchronized with firebase-blueprint.json and firestore.rules.
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const LIMITS = {
  idMax: 128,
  spaceNameMin: 2,
  spaceNameMax: 100,
  clientNameMax: 100,
  spaceDescMax: 500,
  sapModulesMax: 10,
  tCodesMax: 10,
  pageTitleMin: 2,
  pageTitleMax: 160,
  pageSummaryMax: 400,
  sapModuleMax: 24,
  versionLabelMax: 20,
  blocksMax: 60,
  changeNoteMax: 300,
  assetTitleMin: 2,
  assetTitleMax: 160,
  urlMax: 1000,
  fileNameMax: 200,
  fileSizeMaxBytes: 100 * 1024 * 1024,
  displayNameMax: 120,
  departmentMax: 100,
} as const;

export const SAP_MODULES = [
  'S/4HANA',
  'MM',
  'SD',
  'FI',
  'CO',
  'PP',
  'EWM',
  'WM',
  'QM',
  'PM',
  'PS',
  'HR/HCM',
  'MDG',
  'BTP',
  'ABAP',
  'Basis',
] as const;

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'rec';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${cleanPrefix}_${rand}`.slice(0, LIMITS.idMax);
}

export function isValidId(value: string): boolean {
  return value.length >= 1 && value.length <= LIMITS.idMax && ID_PATTERN.test(value);
}

export function isSafeHttpOrLocalUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (trimmed.length > LIMITS.urlMax) return false;
  if (/^\/api\/files\/[a-zA-Z0-9_.-]+$/.test(trimmed)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+$/.test(trimmed)) return true;
  if (trimmed.startsWith('blob:')) return true; // Local preview-mode uploaded file URLs only.
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeFirestoreUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (trimmed.length > LIMITS.urlMax) return false;
  if (/^\/api\/files\/[a-zA-Z0-9_.-]+$/.test(trimmed)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeStringList(raw: string, maxItems: number, maxLen = 64): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((item) => item.slice(0, maxLen));
}

export function validateSpaceInput(input: {
  name: string;
  clientName: string;
  description: string;
  sapModules: string[];
}): string | null {
  const name = input.name.trim();
  if (name.length < LIMITS.spaceNameMin) {
    return `Space name must be at least ${LIMITS.spaceNameMin} characters.`;
  }
  if (name.length > LIMITS.spaceNameMax) {
    return `Space name must be ${LIMITS.spaceNameMax} characters or fewer.`;
  }
  if (input.clientName.trim().length > LIMITS.clientNameMax) {
    return `Client name must be ${LIMITS.clientNameMax} characters or fewer.`;
  }
  if (input.description.trim().length > LIMITS.spaceDescMax) {
    return `Description must be ${LIMITS.spaceDescMax} characters or fewer.`;
  }
  if (input.sapModules.length > LIMITS.sapModulesMax) {
    return `Select up to ${LIMITS.sapModulesMax} SAP modules.`;
  }
  return null;
}

export function validatePageInput(input: {
  title: string;
  summary: string;
  sapModule: string;
  tCodes: string[];
}): string | null {
  const title = input.title.trim();
  if (title.length < LIMITS.pageTitleMin) {
    return `Page title must be at least ${LIMITS.pageTitleMin} characters.`;
  }
  if (title.length > LIMITS.pageTitleMax) {
    return `Page title must be ${LIMITS.pageTitleMax} characters or fewer.`;
  }
  if (input.summary.trim().length > LIMITS.pageSummaryMax) {
    return `Summary must be ${LIMITS.pageSummaryMax} characters or fewer.`;
  }
  if (input.sapModule.trim().length > LIMITS.sapModuleMax) {
    return `SAP module code must be ${LIMITS.sapModuleMax} characters or fewer.`;
  }
  if (input.tCodes.length > LIMITS.tCodesMax) {
    return `Enter up to ${LIMITS.tCodesMax} transaction codes.`;
  }
  return null;
}

export function validateAssetInput(input: {
  title: string;
  url: string;
  storageMode: 'upload' | 'external';
  versionLabel: string;
}): string | null {
  const title = input.title.trim();
  if (title.length < LIMITS.assetTitleMin) {
    return `Asset title must be at least ${LIMITS.assetTitleMin} characters.`;
  }
  if (title.length > LIMITS.assetTitleMax) {
    return `Asset title must be ${LIMITS.assetTitleMax} characters or fewer.`;
  }
  if (input.storageMode === 'external') {
    if (!input.url.trim()) {
      return 'Provide a valid HTTPS link to the video or document.';
    }
    if (!isSafeFirestoreUrl(input.url)) {
      return 'Only http:// and https:// links are allowed.';
    }
  }
  if (!input.versionLabel.trim() || input.versionLabel.trim().length > LIMITS.versionLabelMax) {
    return `Provide a version label (max ${LIMITS.versionLabelMax} characters).`;
  }
  return null;
}
