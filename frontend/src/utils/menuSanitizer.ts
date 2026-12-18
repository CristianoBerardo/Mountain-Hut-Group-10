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

const BLOCK_TAGS = new Set(["BR", "P", "DIV", "LI", "UL", "OL"]);

export function stripHtmlTags(html: string): string {
    if (!html) return "";
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const parts: string[] = [];

    function collectText(node: Node): void {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = (node.textContent || "").trim();
            if (text) parts.push(text);
            return;
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as HTMLElement;
            const isBlock = BLOCK_TAGS.has(el.tagName);
            if (isBlock) parts.push("·");
            node.childNodes.forEach(collectText);
            if (isBlock) parts.push("·");
        }
    }

    collectText(doc.body);

    return parts
        .join(" ")
        .split("·")
        .map((segment) => segment.trim())
        .filter(Boolean)
        .join(" · ");
}