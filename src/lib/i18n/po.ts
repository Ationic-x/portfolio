/** .po reader (GNU gettext): msgctxt = "domain.key" (dots nest), msgid = English
 *  fallback, msgstr = translation (an empty msgstr falls back to the msgid). */

/** Unescapes the string literals of a .po ("...", with \" \n \\). */
function unescapePo(line: string): string {
	const m = line.match(/^"(.*)"$/s);
	const body = m ? m[1] : line;
	return body.replace(/\\(["\\n])/g, (_m, c) => (c === 'n' ? '\n' : c));
}

/** Parses a .po into a msgctxt-to-text map (msgstr, or msgid when empty). */
export function parsePo(src: string): Record<string, string> {
	const entries: Record<string, string> = {};
	let ctx = '';
	let msgid = '';
	let msgstr = '';
	let field: 'ctx' | 'id' | 'str' | null = null;

	const flush = () => {
		if (ctx && (msgid || msgstr)) entries[ctx] = msgstr || msgid;
		ctx = '';
		msgid = '';
		msgstr = '';
		field = null;
	};

	for (const raw of src.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		const m = line.match(/^(msgctxt|msgid|msgid_plural|msgstr(?:\[\d+\])?)\s+"(.*)"$/);
		if (m) {
			const key = m[1];
			if (key === 'msgctxt') {
				flush();
				field = 'ctx';
				ctx += unescapePo(m[2]);
			} else if (key === 'msgid' || key === 'msgid_plural') {
				// a msgid after a closed msgstr starts a new entry; it has no msgctxt
				if (key === 'msgid' && field === 'str') flush();
				field = 'id';
				msgid += unescapePo(m[2]);
			} else {
				field = 'str';
				msgstr += unescapePo(m[2]);
			}
			continue;
		}
		if (line.startsWith('"') && field) {
			const text = unescapePo(line);
			if (field === 'ctx') ctx += text;
			else if (field === 'id') msgid += text;
			else if (field === 'str') msgstr += text;
		}
	}
	flush();
	return entries;
}

export function tree(flat: Record<string, string>): Record<string, unknown> {
	const root: Record<string, unknown> = {};
	for (const [key, text] of Object.entries(flat)) {
		const parts = key.split('.');
		let node = root;
		for (let i = 0; i < parts.length - 1; i++) {
			const p = parts[i];
			if (typeof node[p] !== 'object' || node[p] === null) node[p] = {};
			node = node[p] as Record<string, unknown>;
		}
		node[parts[parts.length - 1]] = text;
	}
	return root;
}

export function merge(
	base: Record<string, unknown>,
	over: Record<string, unknown>
): Record<string, unknown> {
	const out = { ...base };
	for (const [k, v] of Object.entries(over)) {
		const b = out[k];
		out[k] =
			typeof v === 'object' && v !== null && typeof b === 'object' && b !== null
				? merge(b as Record<string, unknown>, v as Record<string, unknown>)
				: v;
	}
	return out;
}

const HAS_MARKS = /\{\w+\}/;

/** Turns leaves with {marks} into interpolation functions: a primitive fills every
 *  mark, an object fills by name. Values stay raw here; render sites sanitize. */
export function withFunctions(node: Record<string, unknown>): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(node)) {
		if (typeof v === 'string') {
			out[k] = HAS_MARKS.test(v)
				? (arg?: unknown) => {
						if (arg === undefined || arg === null) return v;
						return v.replace(/\{(\w+)\}/g, (_m, key: string) =>
							typeof arg === 'object'
								? String((arg as Record<string, unknown>)[key] ?? '')
								: String(arg)
						);
					}
				: v;
		} else if (typeof v === 'object' && v !== null) {
			out[k] = withFunctions(v as Record<string, unknown>);
		} else {
			out[k] = v;
		}
	}
	return out;
}
