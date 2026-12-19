import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import { dataDir as dir, setupFile } from './paths.mjs';
import { ALLOWED_EXTENSIONS, MIME_BY_EXT, INLINE_EXTS } from './file-types';
import fs from 'node:fs';

const derive = promisify(scrypt);
const token = () => randomBytes(32).toString('hex');
type Account = {
  id: number;
  email: string;
  role: string;
  client: number | null;
  hash: string;
};
type Item = {
  id: number;
  client: number;
  parent: number | null;
  kind: string;
  name: string;
  file: string | null;
};

export function portal() {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dir, 'portal.sqlite'));
  db.exec(
    'PRAGMA foreign_keys=ON;' +
      'CREATE TABLE IF NOT EXISTS clients(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE COLLATE NOCASE);' +
      'CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE,hash TEXT,role TEXT,client INTEGER REFERENCES clients);' +
      'CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT,client INTEGER REFERENCES clients,parent INTEGER REFERENCES items ON DELETE CASCADE,kind TEXT,name TEXT,body TEXT,file TEXT);',
  );
  const rootExists = () =>
    !!db.prepare("SELECT id FROM users WHERE role='super'").get();
  let setup = '';
  if (!rootExists()) {
    if (!fs.existsSync(setupFile)) {
      fs.writeFileSync(setupFile, token(), { flag: 'wx', mode: 0o600 });
    }
    setup = fs.readFileSync(setupFile, 'utf8');
    if (!/^[a-f0-9]{64}$/.test(setup))
      throw new Error('Invalid setup code file.');
    console.log(
      'First sign-in: run npm run setup-code privately on this server.',
    );
  }
  const sessions = new Map<string, { id: number; expires: number }>();
  const attempts = new Map<string, number>();
  setInterval(() => {
    attempts.clear();
    for (const [k, v] of sessions)
      if (v.expires < Date.now()) sessions.delete(k);
  }, 600000).unref();
  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.method !== 'GET' && req.get('X-Portal') !== '1')
      return void res.sendStatus(403);
    next();
  });
  api.use(express.json({ limit: '128kb' }));
  const raw = express.raw({ type: 'application/octet-stream', limit: '100mb' });
  function current(req: express.Request) {
    const key =
      req.headers.cookie?.match(
        /(?:^|;\s*)katalis=([a-f0-9]{64})(?:;|$)/,
      )?.[1] || '';
    const session = sessions.get(key);
    const user =
      session && session.expires > Date.now()
        ? (db
            .prepare('SELECT id,email,role,client FROM users WHERE id=?')
            .get(session.id) as Account | undefined)
        : undefined;
    return { key, user };
  }
  api.post('/upload/:id', (req, res, next) => {
    const role = current(req).user?.role;
    if (!role || role === 'viewer') return void res.sendStatus(403);
    raw(req, res, next);
  });
  api.use(async (req, res) => {
    const fail = (error: string, status = 400) => {
      res.status(status).json({ error });
    };
    const ok = () => {
      res.json({ ok: true });
    };
    try {
      const { key, user } = current(req);
      const post = req.method === 'POST';
      const body = Buffer.isBuffer(req.body) ? {} : req.body || {};
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || '')
        .trim()
        .slice(0, 180);
      const content = String(body.body || '')
        .trim()
        .slice(0, 30000);
      const route = req.path;
      if (route === '/logout' && post) {
        sessions.delete(key);
        res.clearCookie('katalis', { path: '/api/portal' });
        return ok();
      }
      if (post && (route === '/login' || route === '/users')) {
        const login = route === '/login';
        const creatingRoot = login && !!setup;
        if (login) {
          const ip = req.ip || '';
          const count = attempts.get(ip) || 0;
          if (count >= 20)
            return fail('Too many attempts. Try again in ten minutes.', 429);
          attempts.set(ip, count + 1);
          if (creatingRoot && body.code !== setup)
            return fail(
              'Check the code using npm run setup-code on the server.',
            );
        } else if (!user || !['super', 'admin'].includes(user.role))
          return fail('Administrator required.', 403);
        if (
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          email.length > 254 ||
          password.length < 12 ||
          password.length > 256
        )
          return fail(
            'Enter a valid email and a password of 12 to 256 characters.',
          );
        const row = db
          .prepare('SELECT * FROM users WHERE email=?')
          .get(email) as Account | undefined;
        const salt =
          login && !creatingRoot && row ? row.hash.slice(0, 64) : token();
        const digest = (await derive(password, salt, 64)) as Buffer;
        let id = row?.id;
        if (!login || creatingRoot) {
          const role = creatingRoot ? 'super' : body.role;
          const client = creatingRoot ? null : Number(body.client);
          if (creatingRoot && (!setup || rootExists()))
            return fail('Setup completed.');
          if (!creatingRoot) {
            const actor = current(req).user;
            if (
              !actor ||
              !(
                actor.role === 'super' ||
                (actor.role === 'admin' && actor.client === client)
              ) ||
              !['admin', 'editor', 'viewer'].includes(role) ||
              !db.prepare('SELECT id FROM clients WHERE id=?').get(client)
            )
              return fail('Invalid client or role.', 403);
          }
          const result = db
            .prepare(
              'INSERT OR IGNORE INTO users(email,hash,role,client) VALUES(?,?,?,?)',
            )
            .run(email, salt + digest.toString('hex'), role, client);
          if (!result.changes) return fail('This email is unavailable.');
          if (!creatingRoot) return ok();
          setup = '';
          fs.rmSync(setupFile, { force: true });
          id = Number(result.lastInsertRowid);
        } else if (
          !row ||
          !timingSafeEqual(digest, Buffer.from(row.hash.slice(64), 'hex'))
        )
          return fail('Incorrect email or password.', 401);
        attempts.delete(req.ip || '');
        sessions.delete(key);
        const sid = token(),
          maxAge = 8 * 3600000;
        sessions.set(sid, { id: id!, expires: Date.now() + maxAge });
        res.cookie('katalis', sid, {
          httpOnly: true,
          sameSite: 'strict',
          secure: req.secure || process.env.PORTAL_HTTPS === '1',
          maxAge,
          path: '/api/portal',
        });
        return ok();
      }
      if (!user) {
        if (route === '/state') return void res.json({ setup: !!setup });
        return fail('Please sign in.', 401);
      }
      const root = user.role === 'super',
        admin = root || user.role === 'admin';
      if (route === '/password' && post) {
        const account = db
          .prepare('SELECT hash FROM users WHERE id=?')
          .get(user.id) as { hash: string };
        const previous = String(body.previous || '');
        if (
          password.length < 12 ||
          password.length > 256 ||
          previous.length > 256
        )
          return fail('Use 12 to 256 characters.');
        const old = (await derive(
          previous,
          account.hash.slice(0, 64),
          64,
        )) as Buffer;
        if (!timingSafeEqual(old, Buffer.from(account.hash.slice(64), 'hex')))
          return fail('Incorrect current password.');
        const salt = token();
        const hash =
          salt + ((await derive(password, salt, 64)) as Buffer).toString('hex');
        if (
          !db
            .prepare('UPDATE users SET hash=? WHERE id=? AND hash=?')
            .run(hash, user.id, account.hash).changes
        )
          return fail('Sign in again.');
        for (const [sid, session] of sessions)
          if (session.id === user.id && sid !== key) sessions.delete(sid);
        return ok();
      }
      const allowed = (id: number) => root || user.client === id;
      if (route === '/clients' && root && post && name) {
        const result = db
          .prepare('INSERT OR IGNORE INTO clients(name) VALUES(?)')
          .run(name);
        if (!result.changes) return fail('Client already exists.');
        return void res.json({ id: Number(result.lastInsertRowid) });
      }
      if (!root && (route === '/clients' || route === '/rename'))
        return fail('Super user required.', 403);
      const client = Number(req.query.client || user.client);
      if (!allowed(client)) return fail('Access denied.', 403);
      if (route === '/state') {
        const clients = db
          .prepare('SELECT * FROM clients WHERE ? OR id=? ORDER BY name')
          .all(+root, user.client);
        const items = db
          .prepare(
            'SELECT id,parent,kind,name,body FROM items WHERE client=? ORDER BY id',
          )
          .all(client);
        const users = admin
          ? db
              .prepare('SELECT id,email,role FROM users WHERE client=?')
              .all(client)
          : [];
        return void res.json({ user, clients, items, users });
      }
      if (!db.prepare('SELECT id FROM clients WHERE id=?').get(client))
        return fail('Select a client.');
      if (route === '/rename' && root && post && name) {
        if (
          !db
            .prepare('UPDATE OR IGNORE clients SET name=? WHERE id=?')
            .run(name, client).changes
        )
          return fail('Client name is already in use.');
        return ok();
      }
      const [, action, param] = route.split('/');
      const id = Number(param || body.parent || 0);
      if (action === 'users' && admin && post && id !== user.id) {
        if (body.role === 'remove')
          db.prepare('DELETE FROM users WHERE client=? AND id=?').run(
            client,
            id,
          );
        else if (['viewer', 'admin', 'editor'].includes(body.role))
          db.prepare('UPDATE users SET role=? WHERE client=? AND id=?').run(
            body.role,
            client,
            id,
          );
        else return fail('Invalid role.');
        return ok();
      }
      const item = db
        .prepare('SELECT * FROM items WHERE client=? AND id=?')
        .get(client, id) as Item | undefined;
      if (action === 'file' && item?.file && req.method === 'GET') {
        const ext = path.extname(item.file);
        res.set('X-Content-Type-Options', 'nosniff');
        res.type(MIME_BY_EXT[ext]);
        if (req.query.download === '1' || !INLINE_EXTS.has(ext)) {
          res.attachment(item.name);
        }
        return void res.sendFile(item.file, { root: dir, cacheControl: false });
      }
      if (!post || user.role === 'viewer') return fail('Access denied.', 403);
      if (action === 'remove' && admin && item) {
        const files = db
          .prepare(
            'WITH RECURSIVE tree AS (SELECT * FROM items WHERE id=? UNION ALL SELECT i.* FROM items i JOIN tree t ON i.parent=t.id) SELECT file FROM tree WHERE file IS NOT NULL',
          )
          .all(id);
        db.prepare('DELETE FROM items WHERE id=?').run(id);
        for (const f of files)
          fs.rmSync(path.join(dir, String(f.file)), { force: true });
        return ok();
      }
      if (action === 'edit' && item && !item.file && name) {
        db.prepare('UPDATE items SET name=?,body=? WHERE id=?').run(
          name,
          content,
          id,
        );
        return ok();
      }
      const insert = db.prepare(
        'INSERT INTO items(client,parent,kind,name,body,file) VALUES(?,?,?,?,?,?)',
      );
      if (
        action === 'upload' &&
        item?.kind === 'section' &&
        Buffer.isBuffer(req.body) &&
        req.body.length
      ) {
        const filename = path
          .basename(String(req.query.name || ''))
          .replace(/[\x00-\x1f\\]/g, '_')
          .slice(0, 180);
        const ext = path.extname(filename).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext))
          return fail('Unsupported file format.');
        const file = token() + ext;
        fs.writeFileSync(path.join(dir, file), req.body, { flag: 'wx' });
        insert.run(
          client,
          id,
          MIME_BY_EXT[ext].startsWith('video/') ? 'video' : 'document',
          filename,
          '',
          file,
        );
        return ok();
      }
      if (action === 'items' && name) {
        const kind = !id
          ? 'space'
          : item?.kind === 'space'
            ? 'page'
            : item?.kind === 'page'
              ? 'section'
              : null;
        if (!kind) return fail('Invalid parent.');
        const result = insert.run(
          client,
          id || null,
          kind,
          name,
          content,
          null,
        );
        return void res.json({ id: Number(result.lastInsertRowid) });
      }
      fail('Invalid request.');
    } catch (error) {
      console.error(error);
      fail('Could not complete request.', 500);
    }
  });
  return api;
}
