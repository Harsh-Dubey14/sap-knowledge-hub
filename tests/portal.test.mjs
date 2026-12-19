import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('client boundaries, roles, content and revocation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-test-'));
  const env = {
    ...process.env,
    PORTAL_DATA_DIR: dir,
    PORT: '0',
    HOST: '127.0.0.1',
  };
  const server = spawn(process.execPath, ['backend/start.mjs'], {
    env,
    windowsHide: true,
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exit = once(server, 'exit');
      server.kill();
      await exit;
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  let log = '';
  for await (const chunk of server.stdout) {
    log += chunk;
    if (log.includes('server listening')) break;
  }
  const base =
    log.match(/http:\/\/localhost:\d+/)[0].replace('localhost', '127.0.0.1') +
    '/api/portal/';
  const code = execFileSync(process.execPath, ['backend/setup-code.mjs'], {
    env,
    encoding: 'utf8',
  }).trim();
  assert.match(code, /^[0-9a-f]{64}$/);
  assert.ok(!log.includes(code));
  const html = await (await fetch(new URL('/', base))).text();
  assert.match(html, /<title>Expound Knowledge Hub/);
  const bundle = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.equal((await fetch(new URL(bundle, base))).status, 200);
  assert.equal((await fetch(new URL('/unknown', base))).status, 404);
  const logo = await fetch(new URL('/brand/expound.png', base));
  assert.equal(logo.headers.get('content-type'), 'image/png');
  const missing = await fetch(new URL('/api/unknown', base));
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /application\/json/);
  const initial = await fetch(base + 'state');
  assert.match(initial.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await initial.json(), { setup: true });
  const anonymousFile = await fetch(base + 'file/1?client=1');
  assert.equal(anonymousFile.status, 401);
  function session() {
    let cookie = '';
    return async (url, data, status = 200, checkHeaders, extraHeaders = {}) => {
      const binary = Buffer.isBuffer(data);
      const response = await fetch(base + url, {
        method: data ? 'POST' : 'GET',
        headers: {
          cookie,
          ...extraHeaders,
          'X-Portal': '1',
          'Content-Type': binary
            ? 'application/octet-stream'
            : 'application/json',
        },
        body: binary ? data : JSON.stringify(data),
      });
      const result = await response.text();
      assert.equal(response.status, status, url + ' ' + result);
      checkHeaders?.(response.headers);
      if (response.headers.has('set-cookie'))
        cookie = response.headers.get('set-cookie').split(';')[0];
      return result.startsWith('{') ? JSON.parse(result) : result;
    };
  }
  const root = session(),
    admin = session(),
    viewer = session(),
    other = session();
  const password = 'sample password for test';
  await root(
    'login',
    { email: 'root@example.org', password, code: 'invalid' },
    400,
  );
  await root('login', { email: 'root@example.org', password, code });
  assert.ok(!existsSync(join(dir, 'setup-code')));
  assert.deepEqual(await viewer('state'), { setup: false });
  for (const name of ['One', 'Two']) await root('clients', { name });
  const add = async (actor, client, role, who) => {
    const email = role + client + '@example.org';
    await actor('users', { client, email, password, role });
    await who('login', { email, password });
  };
  await add(root, 1, 'admin', admin);
  await add(root, 2, 'admin', other);
  await add(admin, 1, 'viewer', viewer);
  let parent = 0;
  for (const name of ['Sales', 'Sales orders', 'Create order'])
    parent = (await admin('items', { name, parent })).id;
  await admin(
    'upload/' + parent + '?name=guide.txt',
    Buffer.from('private guide'),
  );
  await admin('upload/' + parent + '?name=demo.mp4', Buffer.from('test video'));
  const viewerState = await viewer('state');
  assert.equal(viewerState.user.role, 'viewer');
  assert.deepEqual(viewerState.users, []);
  assert.deepEqual(viewerState.clients, [{ id: 1, name: 'One' }]);
  assert.equal(viewerState.items.length, 5);
  assert.deepEqual(viewerState.items, (await admin('state')).items);
  assert.deepEqual(viewerState.items, (await root('state?client=1')).items);
  assert.equal(await viewer('file/4'), 'private guide');
  assert.equal(
    await viewer('file/5?client=1', undefined, 200, (headers) => {
      assert.equal(headers.get('content-type'), 'video/mp4');
      assert.equal(headers.get('content-disposition'), null);
    }),
    'test video',
  );
  assert.equal(
    await viewer(
      'file/5?client=1',
      undefined,
      206,
      (headers) => {
        assert.equal(headers.get('content-range'), 'bytes 0-3/10');
      },
      { Range: 'bytes=0-3' },
    ),
    'test',
  );
  assert.equal(
    await viewer('file/5?client=1&download=1', undefined, 200, (headers) => {
      assert.equal(
        headers.get('content-disposition'),
        'attachment; filename="demo.mp4"',
      );
    }),
    'test video',
  );
  await admin(
    'upload/' + parent + '?name=Sales%20guide.pdf',
    Buffer.from('%PDF-1.7'),
  );
  await viewer('file/6?client=1', undefined, 200, (headers) => {
    assert.equal(headers.get('content-type'), 'application/pdf');
    assert.equal(headers.get('content-disposition'), null);
  });
  await viewer('file/6?client=1&download=1', undefined, 200, (headers) => {
    assert.equal(
      headers.get('content-disposition'),
      'attachment; filename="Sales guide.pdf"',
    );
  });
  await other('file/6?client=1&download=1', undefined, 403);
  await viewer('items', { name: 'invalid' }, 403);
  await viewer('upload/3?name=blocked.txt', Buffer.from('no'), 403);
  await other('state?client=1', undefined, 403);
  await other('file/4?client=1', undefined, 403);
  await other('file/4', undefined, 403);
  await other('upload/3?name=blocked.txt', Buffer.from('no'), 400);
  await other('clients', { name: 'invalid' }, 403);
  const member = (await admin('state')).users.find((m) => m.role === 'viewer');
  await admin('users/' + member.id, { role: 'editor' });
  await viewer('edit/3', { name: 'Updated' });
  await admin('users/' + member.id, { role: 'remove' });
  await viewer('file/4', undefined, 401);
  await viewer('file/5?client=1&download=1', undefined, 401);
  await admin('remove/1', {});
  assert.equal((await admin('state')).items.length, 0);
});
