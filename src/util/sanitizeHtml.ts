import DOMPurify from "dompurify";

const ALLOWED_TAGS = ["a", "b", "br", "em", "i", "li", "ol", "p", "strong", "u", "ul"];
const ALLOWED_ATTR = ["href", "target", "rel"];
const ALLOWED_TAG_SET = new Set(ALLOWED_TAGS);

const DANGEROUS_BLOCK_REGEX = /<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_COMMENT_REGEX = /<!--[\s\S]*?-->/g;
const HTML_TAG_REGEX = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>/g;
const ATTR_REGEX = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function isSafeHref(rawHref: string): boolean {
  const normalized = rawHref
    .replace(/[\u0000-\u0020]+/g, "")
    .trim()
    .toLowerCase();
  if (!normalized) return false;
  if (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:")
  ) {
    return false;
  }
  return true;
}

function escapeAttributeValue(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function hardenLinks(html: string): string {
  if (globalThis.window === undefined) return html;

  const template = document.createElement("template");
  template.innerHTML = html;

  for (const link of Array.from(template.content.querySelectorAll("a"))) {
    const href = link.getAttribute("href");
    if (!href || !isSafeHref(href)) {
      link.replaceWith(...Array.from(link.childNodes));
      continue;
    }

    if (link.getAttribute("target") === "_blank") {
      link.setAttribute("rel", "noopener noreferrer nofollow");
    } else {
      link.removeAttribute("target");
      link.removeAttribute("rel");
    }
  }

  return template.innerHTML;
}

function sanitizeHtmlOnServer(input: string): string {
  const stripped = input
    .replace(DANGEROUS_BLOCK_REGEX, "")
    .replace(HTML_COMMENT_REGEX, "");

  // Track whether an opening <a> tag had a valid href so its matching </a> is also stripped if unwrapped
  const anchorKeepStack: boolean[] = [];

  return stripped.replace(HTML_TAG_REGEX, (fullMatch, rawTagName: string, rawAttrs: string) => {
    const tagName = rawTagName.toLowerCase();
    const isClosing = fullMatch.startsWith("</");

    if (!ALLOWED_TAG_SET.has(tagName)) {
      return "";
    }

    if (tagName === "br") {
      return isClosing ? "" : "<br>";
    }

    if (tagName !== "a") {
      return isClosing ? `</${tagName}>` : `<${tagName}>`;
    }

    if (isClosing) {
      const keepClose = anchorKeepStack.length > 0 ? anchorKeepStack.pop() : false;
      return keepClose ? "</a>" : "";
    }

    let href: string | null = null;
    let target: string | null = null;

    ATTR_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = ATTR_REGEX.exec(rawAttrs)) !== null) {
      const attrName = match[1]?.toLowerCase();
      const attrValue = match[2] ?? match[3] ?? match[4] ?? "";
      if (attrName === "href") {
        href = attrValue;
      } else if (attrName === "target") {
        target = attrValue;
      }
    }

    if (!href || !isSafeHref(href)) {
      anchorKeepStack.push(false);
      return "";
    }

    anchorKeepStack.push(true);
    const safeHref = escapeAttributeValue(href);
    if (target === "_blank") {
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer nofollow">`;
    }
    return `<a href="${safeHref}">`;
  });
}

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";

  if (globalThis.window === undefined) {
    return sanitizeHtmlOnServer(input);
  }

  const clean = DOMPurify.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });

  return hardenLinks(clean);
}
