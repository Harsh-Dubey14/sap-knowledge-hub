import { useEffect, useState, type FormEvent } from 'react';
import {
  Eye,
  FileText,
  Plus,
  LogOut,
  Users,
  Upload,
  ChevronRight,
  Trash2,
  Pencil,
  Library,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { Attachment } from './components/Attachment';
import './portal.css';

type Member = { id: number; email: string; role: string };
type Entry = {
  id: number;
  name: string;
  kind: string;
  parent: number | null;
  body: string;
};
type State = {
  setup?: boolean;
  user?: Member & { client: number | null };
  clients: { id: number; name: string }[];
  users: Member[];
  items: Entry[];
};
const roles = ['viewer', 'editor', 'admin'];
const base = '/api/portal/';
const mobileQuery = '(max-width: 740px)';
const sidebarKey = 'expound.sidebar.collapsed';

function useSidebar() {
  const [mobile, setMobile] = useState(
    () => window.matchMedia(mobileQuery).matches,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(sidebarKey) === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const change = () => {
      setMobile(query.matches);
      setMobileOpen(false);
    };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  function toggle() {
    if (mobile) return setMobileOpen(!mobileOpen);
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(sidebarKey, String(!collapsed));
    } catch {
      // The toggle still works when browser storage is disabled.
    }
  }
  return {
    open: mobile ? mobileOpen : !collapsed,
    toggle,
    closeMobile: () => setMobileOpen(false),
  };
}
async function request(url: string, data?: object) {
  const file = data instanceof File;
  const res = await fetch(
    base + url,
    data
      ? {
          method: 'POST',
          headers: {
            'X-Portal': '1',
            'Content-Type': file
              ? 'application/octet-stream'
              : 'application/json',
          },
          body: file ? data : JSON.stringify(data),
        }
      : { cache: 'no-store' },
  );
  if (res.headers.get('content-type')?.includes('text/html'))
    throw Error(
      'The portal API returned a web page. Restart the Node.js server and check that /api is routed to it.',
    );
  const result = await res.json().catch(() => null);
  if (!res.ok || !result)
    throw Error(
      result?.error ||
        (res.status === 413
          ? 'File exceeds 100 MB.'
          : 'The server could not complete this request. Please try again.'),
    );
  return result;
}
export default function Portal() {
  const sidebar = useSidebar();
  const [state, setState] = useState<State>();
  const [client, setClient] = useState(0);
  const [space, setSpace] = useState(0);
  const [page, setPage] = useState(0);
  const [access, setAccess] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{
    title: string;
    path: string;
    parent?: number;
    entry?: Entry;
  }>();
  const user = state?.user;
  // Preview uses the same workspace controls as a signed-in viewer.
  const role = preview ? 'viewer' : user?.role;
  const root = role === 'super';
  const admin = root || role === 'admin';
  const edit = admin || role === 'editor';
  const items = state?.items || [];
  const spaces = items.filter((i) => i.kind === 'space');
  const current = spaces.find((i) => i.id === space) || spaces[0];
  const pages = items.filter((i) => i.parent === current?.id);
  const active = pages.find((i) => i.id === page) || pages[0];
  const sections = items.filter((i) => i.parent === active?.id);
  const company = state?.clients?.find((c) => c.id === client);
  const query = '?client=' + client;
  async function refresh(id = 0) {
    let result: State = await request(id ? 'state?client=' + id : 'state');
    if (result.user && !id && result.clients.length) {
      id = result.clients[0].id;
      if (!result.user.client) result = await request('state?client=' + id);
    }
    setState(result);
    setClient(id);
  }
  async function connect() {
    setError('');
    try {
      await refresh();
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'Cannot reach the portal server. Check your connection and retry.'
          : (e as Error).message,
      );
    }
  }
  useEffect(() => {
    void connect();
  }, []);
  function reset() {
    sidebar.closeMobile();
    setPreview(false);
    setPage(0);
    setSpace(0);
    setAccess(false);
    setModal(undefined);
  }
  async function run(
    path: string,
    data: Record<string, unknown> | File = {},
    next = client,
  ) {
    if (preview) return;
    setBusy(true);
    setError('');
    try {
      if (path === 'switch') {
        reset();
        await refresh(next);
        return;
      }
      const result = await request(
        path +
          query +
          (data instanceof File
            ? '&name=' + encodeURIComponent(data.name)
            : ''),
        data,
      );
      if (['login', 'logout', 'clients'].includes(path)) {
        reset();
        next = result.id || 0;
      }
      if (path === 'items') {
        sidebar.closeMobile();
        if (!modal?.parent) {
          setSpace(result.id);
          setPage(0);
        } else if (modal.parent === current?.id) setPage(result.id);
      }
      setModal(undefined);
      await refresh(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run(modal?.path || 'login', {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      parent: modal?.parent,
      client,
    });
  }
  const brand = (
    <div className="brand">
      <img
        src="/brand/expound.png"
        width="674"
        height="222"
        alt="Expound Technivo Pvt. Ltd."
      />
    </div>
  );
  const warning = error && <div role="alert">{error}</div>;
  const credentials = (
    <>
      <label>
        Email
        <input required type="email" name="email" autoComplete="username" />
      </label>
      <label>
        Password
        <input
          required
          name="password"
          type="password"
          minLength={12}
          maxLength={256}
          placeholder="At least 12 characters"
          autoComplete={
            modal || state?.setup ? 'new-password' : 'current-password'
          }
        />
      </label>
    </>
  );
  if (!user)
    return (
      <main className="hub login">
        <article>
          {brand}
          <div className="eyebrow">Expound Knowledge Hub</div>
          <h1>
            {!state
              ? error
                ? 'Connection issue'
                : 'Connecting…'
              : state.setup
                ? 'Create super user'
                : 'Sign in'}
          </h1>
          {state && (
            <p>
              {state.setup ? (
                <>
                  Run <code>npm run setup-code</code> in the project folder on
                  the server. Enter the private code below to register the first
                  administrator.
                </>
              ) : (
                'Use the account provided by your administrator.'
              )}
            </p>
          )}
          {state && (
            <form onSubmit={submit}>
              {state.setup && (
                <label>
                  Setup code
                  <input type="password" name="code" required />
                </label>
              )}
              {credentials}
              <button disabled={busy}>
                {state.setup ? 'Create account' : 'Sign in'}{' '}
                <ChevronRight size={16} />
              </button>
            </form>
          )}
          {warning}
          {!state && error && (
            <button onClick={connect}>Retry connection</button>
          )}
          <small>Expound Technivo Pvt. Ltd.</small>
        </article>
      </main>
    );
  const add = (kind: string, parent?: number) => (
    <button
      disabled={busy}
      onClick={() => {
        setError('');
        setModal({
          title: 'New ' + kind,
          path:
            kind === 'client' ? 'clients' : kind === 'user' ? 'users' : 'items',
          parent,
        });
      }}
    >
      <Plus size={16} />
      New {kind}
    </button>
  );
  const controls = (i: Entry) => (
    <div className="controls">
      {edit && ['space', 'page', 'section'].includes(i.kind) && (
        <button
          aria-label={'Edit ' + i.name}
          onClick={() =>
            setModal({
              title: 'Edit ' + i.kind,
              path: 'edit/' + i.id,
              entry: i,
            })
          }
        >
          <Pencil size={15} />
        </button>
      )}
      {admin && (
        <button
          aria-label={'Delete ' + i.name}
          onClick={() =>
            confirm(
              'Permanently delete ' + i.name + ' and everything inside it?',
            ) && run('remove/' + i.id)
          }
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
  const options = roles.map((r) => (
    <option key={r} value={r}>
      {r}
    </option>
  ));
  return (
    <div
      className={sidebar.open ? 'hub shell' : 'hub shell sidebar-closed'}
      aria-busy={busy}
    >
      {preview && (
        <div className="preview-bar">
          <span role="status">
            <Eye size={18} aria-hidden="true" />
            Viewer preview · {company?.name}
          </span>
          <button onClick={() => setPreview(false)}>
            <X size={16} aria-hidden="true" /> Exit preview
          </button>
        </div>
      )}
      <aside id="workspace-sidebar" hidden={!sidebar.open}>
        {brand}
        <strong className="product-name">Expound Knowledge Hub</strong>
        <div className="eyebrow">CLIENT</div>
        {root ? (
          <>
            <select
              aria-label="Client"
              value={client}
              onChange={(e) => run('switch', {}, Number(e.target.value))}
            >
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {add('client')}
          </>
        ) : (
          <strong>{company?.name}</strong>
        )}
        {company && (
          <>
            <div className="eyebrow">SPACES</div>
            {spaces.map((i) => (
              <button
                key={i.id}
                className={!access && i === current ? 'selected' : ''}
                onClick={() => {
                  sidebar.closeMobile();
                  setSpace(i.id);
                  setPage(0);
                  setAccess(false);
                }}
              >
                <Library size={17} />
                {i.name}
              </button>
            ))}
            {edit && add('space')}
            {admin && (
              <>
                <div className="eyebrow">ADMINISTRATION</div>
                <button
                  className={access ? 'selected' : ''}
                  onClick={() => {
                    sidebar.closeMobile();
                    setAccess(true);
                  }}
                >
                  <Users size={17} />
                  Users & rights
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    sidebar.closeMobile();
                    setAccess(false);
                    setError('');
                    setPreview(true);
                    window.scrollTo(0, 0);
                  }}
                >
                  <Eye size={17} /> View as viewer
                </button>
              </>
            )}
          </>
        )}
        {!preview && (
          <footer>
            {user.email}
            <small>{root ? 'Super user' : user.role}</small>
            <button
              onClick={() =>
                setModal({ title: 'Change password', path: 'password' })
              }
            >
              Change password
            </button>
            <button onClick={() => run('logout')}>
              <LogOut size={16} />
              Sign out
            </button>
          </footer>
        )}
      </aside>
      <main>
        <header>
          <button
            className="sidebar-toggle"
            aria-controls="workspace-sidebar"
            aria-expanded={sidebar.open}
            aria-label={sidebar.open ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebar.open ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={sidebar.toggle}
          >
            {sidebar.open ? (
              <PanelLeftClose size={20} />
            ) : (
              <PanelLeftOpen size={20} />
            )}
          </button>
          <Building2 className="company-icon" size={18} />
          <span className="client-name">
            {company?.name || 'Client administration'}
          </span>
          <ChevronRight size={14} />
          <span>
            {access ? 'Users & rights' : current?.name || 'Knowledge hub'}
          </span>
          {!access && current && controls(current)}
        </header>
        <div className="workspace">
          {!modal && warning}
          {!company ? (
            <article>
              <h1>Create your first client</h1>
              <p>Each client has its own accounts, spaces and files.</p>
              {add('client')}
            </article>
          ) : access ? (
            <article>
              <div className="row">
                <h1>Users & rights</h1>
                {root && (
                  <button
                    onClick={() =>
                      setModal({ title: 'Rename client', path: 'rename' })
                    }
                  >
                    Rename client
                  </button>
                )}
                {add('user')}
              </div>
              <p>
                Viewers read all client content. Editors also create and edit
                content and upload files. Admins can delete content and manage
                accounts.
              </p>
              {state.users.map((m) => (
                <div className="member" key={m.id}>
                  <strong>{m.email}</strong>
                  <select
                    aria-label={'Role for ' + m.email}
                    disabled={user.id === m.id}
                    value={m.role}
                    onChange={(e) =>
                      run('users/' + m.id, { role: e.target.value })
                    }
                  >
                    {options}
                  </select>
                  {user.id !== m.id && (
                    <button
                      aria-label={'Remove ' + m.email}
                      onClick={() =>
                        confirm('Remove ' + m.email + ' from this client?') &&
                        run('users/' + m.id, { role: 'remove' })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </article>
          ) : !current ? (
            <article>
              <h1>No spaces yet</h1>
              {edit && (
                <>
                  <p>
                    Create a space for a business area such as Sales or Finance.
                  </p>
                  {add('space')}
                </>
              )}
            </article>
          ) : (
            <>
              <div className="row">
                <h1>{current.name}</h1>
                {edit && add('page', current.id)}
              </div>
              <p>{current.body}</p>
              <nav>
                {pages.map((i) => (
                  <button
                    key={i.id}
                    className={i === active ? 'selected' : ''}
                    onClick={() => setPage(i.id)}
                  >
                    <FileText size={15} />
                    {i.name}
                  </button>
                ))}
              </nav>
              {!active ? (
                <article>No pages in this space yet.</article>
              ) : (
                <>
                  <div className="row">
                    <h2>{active.name}</h2>
                    {controls(active)}
                    {edit && add('section', active.id)}
                  </div>
                  <p>{active.body}</p>
                  {sections.length > 0 && (
                    <div className="anchors">
                      {sections.map((i) => (
                        <a key={i.id} href={'#section-' + i.id}>
                          {i.name}
                        </a>
                      ))}
                    </div>
                  )}
                  {!sections.length && (
                    <article>
                      {edit
                        ? 'Add a section to share documents and videos.'
                        : 'No sections yet.'}
                    </article>
                  )}
                  {sections.map((s, n) => (
                    <article key={s.id} id={'section-' + s.id}>
                      <div className="row">
                        <span className="num">
                          {String(n + 1).padStart(2, '0')}
                        </span>
                        <h3>{s.name}</h3>
                        {controls(s)}
                      </div>
                      <p>{s.body}</p>
                      {items
                        .filter((i) => i.parent === s.id)
                        .map((f) => (
                          <Attachment
                            key={f.id}
                            name={f.name}
                            video={f.kind === 'video'}
                            url={base + 'file/' + f.id + query}
                          >
                            {admin && controls(f)}
                          </Attachment>
                        ))}
                      {edit && (
                        <label className="upload">
                          <Upload size={16} />
                          Upload document or video · 100 MB max
                          <input
                            hidden
                            type="file"
                            disabled={busy}
                            accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.md,.mp4,.mov,.webm,.png,.jpg,.jpeg"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void run('upload/' + s.id, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </article>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </main>
      {modal && (
        <div className="overlay">
          <article role="dialog" aria-label={modal.title}>
            <h2>{modal.title}</h2>
            <form onSubmit={submit}>
              {modal.path === 'password' ? (
                <>
                  <label>
                    Current password
                    <input
                      required
                      type="password"
                      name="previous"
                      autoComplete="current-password"
                    />
                  </label>
                  <label>
                    New password
                    <input
                      required
                      type="password"
                      name="password"
                      minLength={12}
                      maxLength={256}
                      autoComplete="new-password"
                    />
                  </label>
                </>
              ) : modal.path === 'users' ? (
                <>
                  {credentials}
                  <label>
                    Client role<select name="role">{options}</select>
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Name
                    <input
                      name="name"
                      autoFocus
                      required
                      maxLength={180}
                      defaultValue={
                        modal.path === 'rename'
                          ? company?.name
                          : modal.entry?.name
                      }
                    />
                  </label>
                  {!['clients', 'rename'].includes(modal.path) && (
                    <label>
                      Description or instructions
                      <textarea
                        rows={5}
                        name="body"
                        maxLength={30000}
                        defaultValue={modal.entry?.body}
                      />
                    </label>
                  )}
                </>
              )}
              {warning}
              <div className="row">
                <button
                  type="button"
                  className="cancel"
                  onClick={() => {
                    setError('');
                    setModal(undefined);
                  }}
                >
                  Cancel
                </button>
                <button disabled={busy}>Save</button>
              </div>
            </form>
          </article>
        </div>
      )}
    </div>
  );
}
