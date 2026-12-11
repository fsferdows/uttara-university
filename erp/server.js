import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachUser } from './src/auth.mjs';
import { initDb } from './src/db.mjs';
import { createPublicRouter } from './src/public-routes.mjs';
import { createPortalRouter } from './src/portal-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

export function createApp() {
  // Ensure SQLite database is initialized and synced with real catalogs
  initDb();

  const app = express();
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  if (!process.env.VERCEL) {
    app.use(express.static(PUBLIC_DIR, { maxAge: '1d' }));
  }
  app.use(attachUser);

  app.use(createPublicRouter());
  app.use(createPortalRouter());

  app.use((req, res) => {
    res.status(404).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 Not Found - MYUU ERP</title>
  <link href="/temp/assets/css/bootstrap.min.css" rel="stylesheet">
  <link href="/temp/assets/css/style.css" rel="stylesheet">
</head>
<body class="bg-light d-flex align-items-center justify-content-center min-vh-100">
  <div class="card shadow-sm border-0 p-4 text-center" style="max-width:480px;">
    <img src="/temp/assets/img/header_logo.png" alt="UU" style="height:70px;object-fit:contain;" class="mb-3">
    <h3 class="fw-bold text-primary">404 - Page Not Found</h3>
    <p class="text-muted small">The requested ERP route <code>${req.path.replace(/[<>&"]/g, '')}</code> was not found.</p>
    <div class="d-flex justify-content-center gap-2 mt-2">
      <a href="/" class="btn btn-primary btn-sm" style="background:#1D45B5;">ERP Login</a>
      <a href="/tuition-fee-calculator" class="btn btn-outline-primary btn-sm">Fee Calculator</a>
      <a href="/online-admission" class="btn btn-outline-primary btn-sm">Admission</a>
    </div>
  </div>
</body>
</html>`);
  });

  return app;
}

const defaultApp = createApp();
export default defaultApp;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT) || 3001;
  defaultApp.listen(PORT, '127.0.0.1', () => {
    console.log(`Uttara University MYUU ERP running at http://127.0.0.1:${PORT}/`);
  });
}
