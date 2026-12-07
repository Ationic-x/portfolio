/** Rich text for .po values: whitelisted HTML (<b>, <a href>...) passes and the
 *  rest is escaped, so {@html rich(t.x)} stays safe. Plain text is untouched. */

const ALLOWED = new Set([
	'a', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark',
	'code', 'kbd', 'small', 'sup', 'sub', 'span', 'br', 'hr',
	// invisible marker: <ntl>…</ntl> opts its text out of wiki-term linking
	'ntl'
]);
const VOID = new Set(['br', 'hr']);
const URL_OK = /^(https?:|mailto:|tel:|at-net:|#|\/|\.\.?\/)/i;

export function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (c) =>
		({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c
	);
}

/** Rebuilds an allowed open tag keeping only its safe attributes. */
function openTag(name: string, rawAttrs: string): string {
	const isLink = name === 'a';
	let out = `<${name}`;
	const re = /([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
	for (let m = re.exec(rawAttrs); m; m = re.exec(rawAttrs)) {
		const attr = m[1].toLowerCase();
		const value = m[2] ?? m[3] ?? m[4] ?? '';
		if (isLink && attr === 'href') {
			const v = value.trim();
			if (!URL_OK.test(v)) continue;
			out += ` href="${escapeHtml(v)}"`;
		} else if (isLink && attr === 'target') {
			if (value.toLowerCase() === '_blank') out += ' target="_blank" rel="noopener noreferrer"';
		} else if (attr === 'class' || attr === 'title') {
			out += ` ${attr}="${escapeHtml(value)}"`;
		}
	}
	return `${out}>`;
}

/** Escapes the text, lets whitelisted tags through and balances them, so broken
 *  markup in a translation cannot leak past its own key. A missing key renders as empty. */
export function rich(text: string): string {
	if (!text) return '';
	let out = '';
	const stack: string[] = [];
	const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		out += escapeHtml(text.slice(last, m.index));
		last = re.lastIndex;
		const name = m[2].toLowerCase();
		if (!ALLOWED.has(name)) {
			// unknown tag shows literally, escaped
			out += escapeHtml(m[0]);
			continue;
		}
		if (VOID.has(name)) {
			out += `<${name}>`;
			continue;
		}
		if (m[1]) {
			const at = stack.lastIndexOf(name);
			if (at === -1) out += escapeHtml(m[0]);
			else while (stack.length > at) out += `</${stack.pop()}>`;
			continue;
		}
		out += openTag(name, m[3]);
		stack.push(name);
	}
	out += escapeHtml(text.slice(last));
	while (stack.length) out += `</${stack.pop()}>`;
	return out;
}
