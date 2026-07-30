export function renderErrorPage(requestId?: string): string {
  const idAttr = requestId
    ? `<p style="margin-top:1rem;font-size:12px;color:#105243">Ref: ${escapeHtml(requestId)}</p>`
    : "";

  // No inline event handlers — CSP must not require unsafe-inline scripts.
  // Colours match the NotYourManga light palette (standalone HTML, no CSS bundle).
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>This page didn't load</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#FFFDFA" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #FFFDFA; color: #010504; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; background: #C5D1CC; border-radius: 0.75rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #105243; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #2F9E7F; color: #010504; }
      .secondary { background: #C5D1CC; color: #010504; border-color: #99C4B4; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>This page didn't load</h1>
      <p>Something went wrong on our end. You can try refreshing or head back home.</p>
      <div class="actions">
        <a class="primary" href="">Try again</a>
        <a class="secondary" href="/">Go home</a>
      </div>
      ${idAttr}
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
