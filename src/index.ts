import { Hono } from 'hono';

const app = new Hono<{ Bindings: CloudflareBindings }>();

function isValidDomain(domain: string): boolean {
	const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i;
	return domainRegex.test(domain);
}

function isValidImage(buffer: Uint8Array): boolean {
	if (buffer.length < 4) return false;

	// Check for common image signatures
	const signatures = [
		[0x89, 0x50, 0x4e, 0x47], // PNG
		[0xff, 0xd8, 0xff], // JPEG
		[0x47, 0x49, 0x46], // GIF
		[0x00, 0x00, 0x01, 0x00], // ICO
		[0x3c, 0x73, 0x76, 0x67], // SVG (starts with <svg)
		[0x3c, 0x3f, 0x78, 0x6d], // SVG (starts with <?xml)
	];

	return signatures.some(sig => sig.every((byte, index) => buffer[index] === byte));
}

function extractFaviconUrls(html: string, baseUrl: string): string[] {
	const urls: string[] = [];

	const patterns = [
		/<link[^>]*rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]*href=["']([^"']+)["']/gi,
		/<link[^>]*href=["']([^"']+)["'][^>]*rel=["'](?:icon|shortcut icon|apple-touch-icon)["']/gi,
	];

	for (const pattern of patterns) {
		let match;
		while ((match = pattern.exec(html)) !== null) {
			const href = match[1];
			if (href) {
				urls.push(href.startsWith('http') ? href : new URL(href, baseUrl).href);
			}
		}
	}

	return [...new Set(urls)];
}

app.all('/:domain{.+\\.ico}', async c => {
	const domain = c.req
		.param('domain')
		.trim()
		.replace(/\.ico$/, '');

	if (!isValidDomain(domain)) {
		return c.text('Invalid domain format.', 400);
	}

	const baseUrl = `https://${domain}`;

	// Common favicon paths to try
	const commonPaths = [
		'/favicon.ico',
		'/favicon.png',
		'/favicon.svg',
		'/apple-touch-icon.png',
		'/apple-touch-icon-precomposed.png',
		'/images/favicon.ico',
		'/images/favicon.png',
		'/assets/favicon.ico',
		'/assets/favicon.png',
		'/static/favicon.ico',
		'/static/favicon.png',
		'/icon.ico',
		'/icon.png',
		'/logo.ico',
		'/logo.png',
		'/img/favicon.ico',
		'/img/favicon.png',
		'/public/favicon.ico',
		'/public/favicon.png',
		'/dist/favicon.ico',
		'/dist/favicon.png',
		'/build/favicon.ico',
		'/build/favicon.png',
		'/resources/favicon.ico',
		'/resources/favicon.png',
		'/media/favicon.ico',
		'/media/favicon.png',
		'/theme/favicon.ico',
		'/themes/favicon.ico',
	].map(path => baseUrl + path);

	// List of sources to try fetching the favicon from
	const sources = [
		`https://www.google.com/s2/favicons?domain=${domain}&sz=50`,
		`https://icons.duckduckgo.com/ip3/${domain}.ico`,
	].concat(commonPaths);

	// First, try fetching from all sources in order
	for (const source of sources) {
		try {
			const response = await fetch(source, {
				method: c.req.method,
				headers: {
					...Object.fromEntries(c.req.raw.headers.entries()),
					host: new URL(source).host,
					referer: baseUrl,
				},
				redirect: 'follow',
			});

			if (response.ok) {
				const buffer = await response.arrayBuffer();
				if (buffer.byteLength > 0 && isValidImage(new Uint8Array(buffer))) {
					return c.body(buffer, 200, {
						'Content-Type': response.headers.get('content-type') || 'image/x-icon',
						'Cache-Control': 'public, max-age=86400',
					});
				}
			}
		} catch (error) {
			console.error(`Error fetching from ${source}: ${error}`);
		}
	}

	// Second, parse HTML to find favicon links
	try {
		const htmlResponse = await fetch(baseUrl, {
			method: c.req.method,
			headers: {
				...Object.fromEntries(c.req.raw.headers.entries()),
				host: new URL(baseUrl).host,
				referer: baseUrl,
				'Content-Type': 'text/html',
			},
			redirect: 'follow',
		});

		if (htmlResponse.ok) {
			const html = await htmlResponse.text();
			const faviconUrls = extractFaviconUrls(html, baseUrl);

			for (const faviconUrl of faviconUrls) {
				try {
					const response = await fetch(faviconUrl, {
						method: 'GET',
						headers: {
							...Object.fromEntries(c.req.raw.headers.entries()),
							host: new URL(baseUrl).host,
							referer: baseUrl,
						},
						redirect: 'follow',
					});

					if (response.ok) {
						const buffer = await response.arrayBuffer();
						if (buffer.byteLength > 0 && isValidImage(new Uint8Array(buffer))) {
							return c.body(buffer, 200, {
								'Content-Type': response.headers.get('content-type') || 'image/x-icon',
								'Cache-Control': 'public, max-age=86400',
							});
						}
					}
				} catch (error) {
					console.error(`Error fetching favicon URL ${faviconUrl}: ${error}`);
				}
			}
		}
	} catch (error) {
		console.error(`Error fetching HTML from ${baseUrl}: ${error}`);
	}

	// Finally, return a default SVG favicon
	const firstLetter = domain.charAt(0).toUpperCase();
	const svgContent = `
      <svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="#cccccc"/>
        <text x="50%" y="50%" font-size="48" text-anchor="middle" dominant-baseline="middle" fill="#000000">${firstLetter}</text>
      </svg>
    `;

	return c.body(svgContent, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
});

export default app;
