import { useState } from 'react';
import { ArrowRight, FolderKanban, GitBranch, ShieldCheck, Video } from 'lucide-react';
import { HERO_IMAGE_URL, THUMB_MM_URL, THUMB_FICO_URL } from '../data/seedData';

interface LandingViewProps {
  onSignInGoogle: () => Promise<void>;
  onEnterPreview: () => void;
  authLoading: boolean;
  authError: string | null;
}

export function LandingView({
  onSignInGoogle,
  onEnterPreview,
  authLoading,
  authError,
}: LandingViewProps) {
  const [heroBroken, setHeroBroken] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Katalis
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#overview" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#capabilities" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#permissions" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Permissions
            </a>
            <a href="#workflows" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Workflows
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignInGoogle}
            disabled={authLoading}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Split Hero Section */}
        <section id="overview" className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#0F4C81] tracking-wide mb-4">
                SAP Implementation Knowledge Platform
              </p>
              <h1 className="text-4xl lg:text-[46px] font-bold tracking-tight text-[#0F172A] leading-[1.12] mb-5">
                Organize every SAP guide, master data sheet, and training video in one governed hub
              </h1>
              <p className="text-[15px] text-[#475569] leading-[1.65] max-w-[54ch] mb-8">
                Create dynamic client and internal spaces, author structured transaction guides, control access by role, and track every document revision from draft to client release.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F4C81] rounded-lg hover:bg-[#0A3B66] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                >
                  Sign in with Google
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onEnterPreview}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore demo workspace
                </button>
              </div>

              {authError && (
                <p role="alert" className="mt-4 text-sm text-[#B91C1C]">
                  {authError}
                </p>
              )}

              <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#64748B]">
                <span>S/4HANA &amp; EWM Ready</span>
                <span aria-hidden="true">·</span>
                <span>Role-Based Access Control</span>
                <span aria-hidden="true">·</span>
                <span>Immutable Version History</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0]">
                {!heroBroken ? (
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Enterprise SAP consultants reviewing system architecture in a modern glass conference studio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroBroken(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0F4C81] to-[#1E293B] flex items-center justify-center p-8 text-white">
                    <span className="text-lg font-semibold">Katalis SAP Knowledge Hub</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column summary strip directly below hero split */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-y border-[#E2E8F0] bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
            {[
              { label: 'Workspace Model', value: 'Internal & Client' },
              { label: 'Access Tiers', value: '4 Strict Roles' },
              { label: 'Supported Media', value: 'Videos, PDF, XLSX' },
              { label: 'Revision Control', value: 'Snapshot & Diff' },
            ].map((item) => (
              <div key={item.label} className="px-6 py-5">
                <p className="text-xs text-[#64748B] mb-1">{item.label}</p>
                <p className="text-base font-semibold text-[#0F172A] tabular-nums">{item.value}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-[#E2E8F0]">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-[#0F172A] mb-3">
              Built for how SAP delivery teams actually manage knowledge
            </h2>
            <p className="text-[15px] text-[#475569] leading-relaxed">
              Replace scattered SharePoint folders, emailed spreadsheets, and untracked recordings with structured spaces mapped directly to clients, modules, and transactions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                icon: FolderKanban,
                title: 'Dynamic Spaces & Pages',
                body: 'Spin up isolated spaces for each client rollout or internal CoE. Compose pages with headings, T-code step checklists, field matrices, and governance notes.',
              },
              {
                icon: Video,
                title: 'Training Videos & Docs',
                body: 'Upload MP4 walkthroughs, PDF SOPs, Excel master data templates, and workshop decks—or link approved external SharePoint and YouTube recordings.',
              },
              {
                icon: GitBranch,
                title: 'Version Control & Diffs',
                body: 'Every published edit records an immutable snapshot with changelog notes. Compare revisions block by block and restore earlier releases cleanly.',
              },
              {
                icon: ShieldCheck,
                title: 'Role-Based Access',
                body: 'Separate Space Admins, Editors, Reviewers, and Client Viewers. Draft cutover sheets stay internal until reviewers publish them to client users.',
              },
            ].map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="pt-4 border-t border-[#CBD5E1]">
                  <Icon className="w-5 h-5 text-[#0F4C81] mb-3" />
                  <h3 className="text-base font-semibold text-[#0F172A] mb-2">{cap.title}</h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{cap.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Permissions & Workflows Visual Band */}
        <section id="permissions" className="max-w-[1200px] mx-auto px-6 py-16 border-t border-[#E2E8F0]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-stretch">
            <div className="flex flex-col justify-between bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="h-56 overflow-hidden bg-[#E2E8F0]">
                <img
                  src={THUMB_MM_URL}
                  alt="Organized industrial inventory racks representing SAP Material Master data structure"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-xs text-[#64748B] mb-2">Master Data Governance · MM / EWM / FI</p>
                <h3 className="text-lg font-semibold text-[#0F172A] mb-2">
                  One authoritative source for every load template
                </h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Pair Material Master and Chart of Accounts spreadsheets with step-by-step T-code instructions and clear version labels so plant teams never upload outdated sheets.
                </p>
              </div>
            </div>

            <div id="workflows" className="flex flex-col justify-between bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="h-56 overflow-hidden bg-[#E2E8F0]">
                <img
                  src={THUMB_FICO_URL}
                  alt="Clean corporate finance atrium symbolizing structured governance and access control"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-xs text-[#64748B] mb-2">Client Separation · RBAC &amp; Audit Trail</p>
                <h3 className="text-lg font-semibold text-[#0F172A] mb-2">
                  Draft internally, publish securely to clients
                </h3>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Consultants iterate on drafts and reviewers sign off before anything becomes visible to Client Viewers. Every publish, upload, and role change is logged.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>Katalis · Enterprise SAP Knowledge &amp; Training Hub</span>
          <span>Secure workspaces backed by Firebase Firestore &amp; role-based rules</span>
        </div>
      </footer>
    </div>
  );
}
