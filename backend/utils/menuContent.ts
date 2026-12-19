import sanitizeHtml from "sanitize-html";
import { InvalidRequestError } from "../errors/AppError";
import { requiredString } from "./requestValidation";

// Validate menu content and sanitize its HTML while preserving basic formatting and nested lists
// Return the sanitized HTML or throw InvalidRequestError if the input is invalid or has no visible text
export function validateMenuContent(value: unknown): string {
  const content = requiredString(value, "content");
  let hasVisibleText = false;

  // Preserve paragraphs, basic formatting and nested lists
    const sanitizedContent = sanitizeHtml(content, {
    // Paragraph, line break, strong importance, emphasis, bold, italic, bulleted list, numbered list and list item
    allowedTags: ["p", "br", "strong", "em", "b", "i", "ul", "ol", "li"],
    allowedAttributes: {},

    // Run this callback for each text fragment encountered during sanitization
    textFilter: (text) => {
      // Build a temporary copy used only to check whether text is present
      // \s matches whitespace and g replaces every occurrence
      // \u200B-\u200D matches zero-width space, non-joiner and joiner characters
      // \uFEFF matches the byte order mark and zero-width no-break space
      const visibleText = text.replace(/[\s\u200B-\u200D\uFEFF]/g, "");

      // Keep the flag true once any fragment contains non-empty text
      if (visibleText.length > 0) {
        hasVisibleText = true;
      }

      // Preserve the original fragment so spaces and joiners are not removed
      return text;
    },
  });

  // Reject empty editor content and content removed by sanitization
  if (!hasVisibleText) {
    throw new InvalidRequestError("content must contain some text");
  }

  return sanitizedContent.trim();
}
