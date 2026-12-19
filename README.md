# Expound Knowledge Hub

Expound Technivo Pvt. Ltd. client portal for SAP documents and training videos. One Node.js process serves the React app and its API.

| Directory | Contents |
| --- | --- |
| `app/` | React, styles, Vite, HTML and public brand assets |
| `backend/` | Express server, SQLite database access, file storage and startup scripts |
| `tests/` | Portal integration tests and Office document preview tests |

The [logo](https://www.expoundtechnivo.com/_next/static/media/expound-footer-logo.ad105ff0.png) and [mark](https://www.expoundtechnivo.com/_next/static/media/expound-footer-logo-small.d132926d.png) are served locally from `app/public/brand/`.

## Development

Use Node.js 24 LTS with npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Express starts Vite for React development and handles the API on the same port. Set `PORT` to change it.

## Client portal

1. On first launch, open a second terminal in the project root on the same machine and run `npm run setup-code` as the server account. Paste the private code into **Create super user**. Choose an email and a password of at least 12 characters. Registration removes the code file. Existing installations keep their accounts.
2. Choose **New client**. Under **Users & rights**, add an admin for that client. Give them their initial password privately and have them use **Change password** after signing in.
3. Choose **New space** (Sales), **New page** (Sales orders), then **New section** (Create an order). Enter instructions and attach documents or videos up to 100 MB each. Content is shared immediately with every account assigned to the selected client.
4. Choose **Administration → View as viewer** to preview the current client's content. **Exit preview** restores your controls on the page you are viewing. This is a visual preview within your own session. For an independent permission check, sign in with a viewer account in a private browser window.
5. Viewers read and download. Editors can also create, edit and upload. Admins can also delete content and manage users within their client. The super user can switch between clients. Each email identifies one account. Removing an account revokes its access. Deleting a space or page deletes everything inside it.

The portal uses SQLite and local files under the server account's home directory in `.katalis`. Keep this directory private and back up the entire directory with the server stopped. Set `PORTAL_DATA_DIR` to use another persistent directory outside the web project. Run one server instance. Sessions expire after eight hours or a server restart. Use HTTPS for client access and set `PORTAL_HTTPS=1` behind a TLS proxy.

Run `npm run lint` for type checks and `npm test` to build and run the tests. The integration test starts an isolated server with a temporary database.

## Production

Stop the development server with Ctrl+C before using the same port for production. If either build entry file is missing, `npm start` runs the build automatically with the installed development dependencies.

```sh
npm run build
npm start
```

The build generates `app/dist/` and `backend/dist/server.js`. Rebuild and restart the process together after a change. Running a new frontend against an older server can leave the login page unable to load. Check `/api/health` and `/api/portal/state`. Both must return JSON. Forward the entire site, including `/api/`, to Express.

The server listens on `127.0.0.1:3000` by default. See `.env.example` for host, port, storage and HTTPS settings. Use a reverse proxy with HTTPS and allow request bodies up to 100 MB for video uploads. Have a backup and restore procedure for the portal data directory before onboarding clients.
