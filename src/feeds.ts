// The page behind /feeds. A shell only: every interest, dial, history and learned term is created
// and kept in the visitor's browser by public/feeds-app/feeds.js, so there is nothing personal
// here to render and nothing to sign in to.
import { BUILD_COMMIT } from "./build-info";
import { SITE_ORIGIN } from "./pages";

export function feedsPage(): string {
  const v = encodeURIComponent(BUILD_COMMIT.slice(0, 12));
  const title = "Tuned — Your interests. Your algorithms.";
  const desc = "Give every interest its own feed and its own algorithm. Watching never changes a feed. Only you do. No account.";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${SITE_ORIGIN}/feeds">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${SITE_ORIGIN}/feeds">
<meta property="og:type" content="website">
<meta property="og:image" content="${SITE_ORIGIN}/feeds-app/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F4F0E6">
<link rel="icon" href="/icon-192.png">
<link rel="modulepreload" href="/feeds-app/store.js">
<link rel="modulepreload" href="/feeds-app/rank.js">
<link rel="preload" href="/feeds-app/bricolage.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/feeds-app/feeds.css?v=${v}">
</head>
<body>
<div id="app"><noscript><p class="nojs">Your feeds are built and stored in your own browser, so this page needs JavaScript.</p></noscript></div>
<div id="toast" role="status" aria-live="polite"></div>
<script type="module" src="/feeds-app/feeds.js?v=${v}"></script>
</body>
</html>`;
}
