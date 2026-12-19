import { InvalidRequestError } from "../errors/AppError";
import { validateMenuContent } from "../utils/menuContent";

describe("validateMenuContent", () => {
  it("accepts plain text and trims only surrounding whitespace", () => {
    expect(validateMenuContent("  Soup with bread  ")).toBe("Soup with bread");
  });

  it.each([
    "<p>Soup<br />Bread</p>",
    "<p><strong>Soup</strong> and <em>bread</em></p>",
    "<p><b>Soup</b> and <i>bread</i></p>",
    "<ul><li>Soup</li><li>Bread</li></ul>",
    "<ol><li>Soup</li><li>Bread</li></ol>",
    "<ul><li>Main course<ul><li>Vegetarian option</li></ul></li></ul>",
    "<ol><li>Main course<ul><li>Vegetarian option</li></ul></li></ol>",
  ])("preserves supported formatting in %s", (content) => {
    expect(validateMenuContent(content)).toBe(content);
  });

  it("removes scripts, styles, images, handlers and attributes", () => {
    const content =
      '<script>alert("x")</script><style>p { color: red }</style>' +
      '<p class="menu" style="color:red" onclick="alert(1)">' +
      '<strong title="title">Soup</strong><img src="x" onerror="alert(1)" /></p>';

    expect(validateMenuContent(content)).toBe("<p><strong>Soup</strong></p>");
  });

  it("removes unsupported tags while preserving their readable text", () => {
    expect(
      validateMenuContent(
        '<h1>Menu</h1><p><a href="javascript:alert(1)">Soup</a></p>',
      ),
    ).toBe("Menu<p>Soup</p>");
  });

  it("preserves spaces between formatted words and joiners within text", () => {
    const content = "<p><strong>Soup</strong> with bread a\u200Db</p>";
    expect(validateMenuContent(content)).toBe(content);
  });

  it("escapes text entities without interpreting them as HTML", () => {
    expect(validateMenuContent("<p>Soup &amp; bread &lt;3</p>")).toBe(
      "<p>Soup &amp; bread &lt;3</p>",
    );
  });

  it.each([
    { name: "missing value", value: undefined },
    { name: "null", value: null },
    { name: "number", value: 42 },
    { name: "boolean", value: true },
    { name: "object", value: {} },
    { name: "array", value: ["Soup"] },
    { name: "empty string", value: "" },
    { name: "whitespace", value: " \t\r\n " },
    { name: "empty paragraph", value: "<p></p>" },
    { name: "editor placeholder", value: "<p><br></p>" },
    { name: "non-breaking space entity", value: "<p>&nbsp;</p>" },
    { name: "numeric space entities", value: "<p>&#160;&#x200B;</p>" },
    { name: "invisible characters", value: "<p>\u200B\u200C\u200D\uFEFF</p>" },
    { name: "script only", value: "<script>alert(1)</script>" },
    { name: "style only", value: "<style>p { color: red }</style>" },
    { name: "image only", value: '<img src="x" alt="Soup">' },
    { name: "comment only", value: "<!-- Soup -->" },
  ])("rejects $name", ({ value }) => {
    expect(() => validateMenuContent(value)).toThrow(InvalidRequestError);
  });
});
