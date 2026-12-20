import { sanitizeHtml } from "./sanitizeHtml";

describe("sanitizeHtml", () => {
  it("should return empty string for null or empty input", () => {
    expect(sanitizeHtml(null)).toBe("");
    expect(sanitizeHtml(undefined)).toBe("");
    expect(sanitizeHtml("")).toBe("");
  });

  it("should preserve allowed inline and block formatting tags while stripping disallowed attributes", () => {
    const html = '<p class="lead">Hallo <strong onclick="alert(1)">Welt</strong>!<br/><em>Kursiv</em></p>';
    expect(sanitizeHtml(html)).toBe("<p>Hallo <strong>Welt</strong>!<br><em>Kursiv</em></p>");
  });

  it("should unwrap disallowed tags and strip script/style blocks completely", () => {
    const html = "<div><span>Text</span><script>alert('xss')</script><style>body{display:none}</style></div>";
    expect(sanitizeHtml(html)).toBe("Text");
  });

  it("should preserve valid links and enforce rel on target=_blank", () => {
    const external = '<a href="https://shortbox.de" target="_blank" onclick="evil()">Shortbox</a>';
    expect(sanitizeHtml(external)).toBe(
      '<a href="https://shortbox.de" target="_blank" rel="noopener noreferrer nofollow">Shortbox</a>'
    );

    const sameTab = '<a href="/de" target="_self" rel="author">Start</a>';
    expect(sanitizeHtml(sameTab)).toBe('<a href="/de">Start</a>');
  });

  it("should unwrap links without href or with unsafe javascript/data protocols", () => {
    expect(sanitizeHtml("<a>Ohne Link</a>")).toBe("Ohne Link");
    expect(sanitizeHtml('<a href="javascript:alert(1)">Klick</a>')).toBe("Klick");
    expect(sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">Data</a>')).toBe("Data");
  });
});
