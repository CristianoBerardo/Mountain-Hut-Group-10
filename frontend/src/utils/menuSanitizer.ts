const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'UL', 'OL', 'LI']);

export function sanitizeMenuHtml(dirtyHtml: string): string {
    if (!dirtyHtml) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(dirtyHtml, 'text/html');

    function cleanNode(node: Node): void {
        const children = Array.from(node.childNodes);
        for (const child of children) {
            if (child.nodeType === Node.ELEMENT_NODE) {
                const el = child as HTMLElement;
                if (!ALLOWED_TAGS.has(el.tagName)) {
                    const textNode = document.createTextNode(el.textContent || '');
                    node.replaceChild(textNode, el);
                } else {
                    while (el.attributes.length > 0) {
                        el.removeAttribute(el.attributes[0].name);
                    }
                    cleanNode(el);
                }
            }
        }
    }

    function normalizeDivs(root: HTMLElement): void {
        root.querySelectorAll("div").forEach((div) => {
            const p = root.ownerDocument.createElement("p");
            while (div.firstChild) p.appendChild(div.firstChild);
            div.replaceWith(p);
        });
    }

    normalizeDivs(doc.body);
    cleanNode(doc.body);
    return doc.body.innerHTML;
}

export function stripHtmlTags(html: string): string {
    if (!html) return "";
    const withSpaces = html
        .replace(/<(br|\/p|\/div|\/li|\/ul|\/ol)[^>]*>/gi, " · ")
        .replace(/<[^>]+>/g, " ");
    const parser = new DOMParser();
    const doc = parser.parseFromString(withSpaces, "text/html");
    return (doc.body.textContent || "")
        .replace(/(\s*·\s*)+/g, " · ")
        .replace(/^\s*·\s*|\s*·\s*$/g, "")
        .replace(/\s+/g, " ")
        .trim();
}