import { ActionIcon, Box, Divider, Group, Tooltip } from "@mantine/core";
import { Bold, IndentDecrease, IndentIncrease, Italic, List } from "lucide-react";
import { useEffect, useRef } from "react";

interface MenuRichTextEditorProps {
    value: string;
    onChange: (html: string) => void;
    disabled?: boolean;
    placeholder?: string;
}

function unwrap(el: Element) {
    const parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
}

// Chrome can emit invalid or unsupported markup while editing
function normalizeEditorDom(root: HTMLElement) {
    root.querySelectorAll("blockquote, span, font").forEach(unwrap);
    root.querySelectorAll("p").forEach((p) => {
        if (p.querySelector("ul, ol")) unwrap(p);
    });
    root.querySelectorAll("*").forEach((el) => {
        for (const attr of Array.from(el.attributes)) el.removeAttribute(attr.name);
    });
}

export default function MenuRichTextEditor({
    value,
    onChange,
    disabled = false,
    placeholder = "Write the menu items here (e.g., Polenta concia, local cheeses, homemade strudel)...",
}: MenuRichTextEditorProps) {
    const editorRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (editorRef.current && editorRef.current.innerHTML !== value) {
            editorRef.current.innerHTML = value || "";
        }
    }, [value]);

    useEffect(() => {
        document.execCommand("defaultParagraphSeparator", false, "p");
    }, []);

    const execCommand = (command: string) => {
        if (disabled) return;
        editorRef.current?.focus();
        document.execCommand(command, false);
        if (editorRef.current) {
            normalizeEditorDom(editorRef.current);
            onChange(editorRef.current.innerHTML);
        }
    };

    const handleInput = () => {
        if (editorRef.current) {
            normalizeEditorDom(editorRef.current);
            const html = editorRef.current.innerHTML;
            const isEmpty = html === "<br>" || html === "<div><br></div>" || html === "<p><br></p>";
            onChange(isEmpty ? "" : html);
        }
    };

    return (
        <Box
            style={{
                border: `1px solid ${disabled ? "rgba(0,0,0,0.12)" : "rgba(45, 71, 57, 0.35)"}`,
                borderRadius: 12,
                overflow: "hidden",
                backgroundColor: disabled ? "#f9f8f5" : "#ffffff",
            }}
        >
            {!disabled && (
                <Group
                    gap={4}
                    px="xs"
                    py={6}
                    style={{
                        backgroundColor: "#f4f1ea",
                        borderBottom: "1px solid rgba(45, 71, 57, 0.15)",
                    }}
                >
                    <Tooltip label="Bold" withArrow>
                        <ActionIcon
                            variant="subtle"
                            color="#2d4739"
                            size="sm"
                            type="button"
                            aria-label="Bold"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                execCommand("bold");
                            }}
                        >
                            <Bold size={16} />
                        </ActionIcon>
                    </Tooltip>

                    <Tooltip label="Italic" withArrow>
                        <ActionIcon
                            variant="subtle"
                            color="#2d4739"
                            size="sm"
                            type="button"
                            aria-label="Italic"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                execCommand("italic");
                            }}
                        >
                            <Italic size={16} />
                        </ActionIcon>
                    </Tooltip>

                    <Divider orientation="vertical" mx={4} />

                    <Tooltip label="Bullet list" withArrow>
                        <ActionIcon
                            variant="subtle"
                            color="#2d4739"
                            size="sm"
                            type="button"
                            aria-label="Bullet list"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                execCommand("insertUnorderedList");
                            }}
                        >
                            <List size={16} />
                        </ActionIcon>
                    </Tooltip>

                    <Tooltip label="Sub-item (Indent list item)" withArrow>
                        <ActionIcon
                            variant="subtle"
                            color="#2d4739"
                            size="sm"
                            type="button"
                            aria-label="Indent list item"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                execCommand("indent");
                            }}
                        >
                            <IndentIncrease size={16} />
                        </ActionIcon>
                    </Tooltip>

                    <Tooltip label="Outdent list item" withArrow>
                        <ActionIcon
                            variant="subtle"
                            color="#2d4739"
                            size="sm"
                            type="button"
                            aria-label="Outdent list item"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                execCommand("outdent");
                            }}
                        >
                            <IndentDecrease size={16} />
                        </ActionIcon>
                    </Tooltip>
                </Group>
            )}

            <Box
                ref={editorRef}
                contentEditable={!disabled}
                onInput={handleInput}
                data-placeholder={placeholder}
                className="mh-menu-content"
                p="md"
                style={{
                    minHeight: 130,
                    outline: "none",
                    fontSize: "0.95rem",
                    lineHeight: 1.6,
                    color: "#1e2b24",
                }}
            />
        </Box>
    );
}