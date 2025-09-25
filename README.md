# Website Icons Proxy

This repository contains [Cloudflare Worker](https://workers.cloudflare.com) that proxies favicons from websites.

Cloudflare Workers are like serverless cloud functions, but they also can cache stuff in Cloudflare CDN to make things faster. If you are not familiar with Cloudflare Workers, visit [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/). Or you can just press the button instead:

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/DikaArdnt/favicon-proxy)

## Usage example

Currently, the worker exposes only one endpoint that returns favicon of requested domain:

```html
<img src="https://your-domain.workers.dev/google.com.ico" />
```

## Endpoints

### `/:domain.ico`

What it does under the hood:

1. It first tries to fetch favicons from predefined sources like Google (`https://www.google.com/s2/favicons?domain=${domain}&sz=50`) and DuckDuckGo (`https://icons.duckduckgo.com/ip3/${domain}.ico`), along with common paths.
2. If that fails, it fetches the HTML of the domain and uses regex patterns to match `<link>` elements with `rel` attributes like `icon`, `shortcut icon`, or `apple-touch-icon` to find favicon URLs.
3. As a final fallback, if all previous steps fail, it generates an SVG placeholder with the first letter of the domain.

## Developing the worker

Clone the repository. Then, install dependencies:

```bash
npm ci
```

Open another terminal and then run the worker in development mode:

```bash
wrangler dev
```