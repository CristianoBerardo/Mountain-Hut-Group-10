import {
    Alert,
    Badge,
    Box,
    Button,
    Center,
    Divider,
    Group,
    Loader,
    Modal,
    Select,
    Stack,
    Text,
} from "@mantine/core";
import DOMPurify from "dompurify";
import { Edit3, History, Lock, Save, Trash2, UtensilsCrossed } from "lucide-react";
import { useEffect, useState } from "react";
import { createMenu, getMenus } from "../../api/menuAPI";
import { ApiError } from "../../api/request";
import {
    assignMenuToSlot,
    getSlotMenu,
    removeMenuFromSlot,
    updateSlotMenu,
} from "../../api/slotAPI";
import type { MenuDTO } from "../../dto/MenuDTO";
import { sanitizeMenuHtml, stripHtmlTags } from "../../utils/menuSanitizer";
import MenuRichTextEditor from "./MenuRichTextEditor";

interface SlotMenuSectionProps {
    slotId: string;
    slotStartTime: string;
}

export default function SlotMenuSection({ slotId, slotStartTime }: SlotMenuSectionProps) {
    const [currentMenu, setCurrentMenu] = useState<MenuDTO | null>(null);
    const [previousMenus, setPreviousMenus] = useState<MenuDTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const [isEditing, setIsEditing] = useState(false);
    const [selectedPreviousMenuId, setSelectedPreviousMenuId] = useState<string | null>(null);
    const [draftHtml, setDraftHtml] = useState<string>("");
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

    const isPastSlot = new Date(slotStartTime) <= new Date();

    useEffect(() => {
        let active = true;

        async function loadMenuData() {
            setLoading(true);
            setError(null);
            setSuccess(null);
            setIsEditing(false);
            setSelectedPreviousMenuId(null);

            try {
                const assignedPromise = getSlotMenu(slotId).catch((err) => {
                    if (err instanceof ApiError && err.status === 404) {
                        return null;
                    }
                    throw err;
                });

                const [assigned, history] = await Promise.all([
                    assignedPromise,
                    getMenus().catch(() => [] as MenuDTO[]),
                ]);

                if (!active) return;
                setCurrentMenu(assigned);
                setPreviousMenus(history);
                setDraftHtml(assigned?.content ?? "");
            } catch (err) {
                if (!active) return;
                setError(err instanceof Error ? err.message : "Failed to load slot menu.");
            } finally {
                if (active) setLoading(false);
            }
        }

        void loadMenuData();
        return () => {
            active = false;
        };
    }, [slotId]);

    const handleStartEdit = () => {
        setError(null);
        setSuccess(null);
        setDraftHtml(currentMenu?.content ?? "");
        setSelectedPreviousMenuId(null);
        setIsEditing(true);
    };

    const handleSelectPreviousMenu = (menuId: string | null) => {
        setSelectedPreviousMenuId(menuId);
        if (!menuId) return;
        const found = previousMenus.find((m) => m.id === menuId);
        if (found) {
            setDraftHtml(found.content);
        }
    };

    const handleSave = async () => {
        const plainText = stripHtmlTags(draftHtml);
        if (!plainText) {
            setError("Please enter the menu content before saving.");
            return;
        }

        setSaving(true);
        setError(null);
        setSuccess(null);

        try {
            const cleanedHtml = sanitizeMenuHtml(draftHtml);
            const matchedPrevious = previousMenus.find((m) => m.id === selectedPreviousMenuId);
            const isUnchangedReuse =
                Boolean(matchedPrevious) &&
                sanitizeMenuHtml(matchedPrevious!.content) === cleanedHtml;

            let savedMenu: MenuDTO;

            if (!currentMenu) {
                if (isUnchangedReuse && matchedPrevious) {
                    const assignment = await assignMenuToSlot(slotId, matchedPrevious.id);
                    savedMenu = assignment.menu;
                } else {
                    const created = await createMenu(cleanedHtml);
                    const assignment = await assignMenuToSlot(slotId, created.id);
                    savedMenu = assignment.menu;
                }
            } else {
                const assignment = await updateSlotMenu(
                    slotId,
                    isUnchangedReuse && matchedPrevious
                        ? { menu_id: matchedPrevious.id }
                        : { content: cleanedHtml },
                );
                savedMenu = assignment.menu;
            }

            setCurrentMenu(savedMenu);
            setIsEditing(false);
            setSelectedPreviousMenuId(null);
            setSuccess("Menu saved for this slot.");

            const updatedHistory = await getMenus().catch(() => previousMenus);
            setPreviousMenus(updatedHistory);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to save menu.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        setConfirmDeleteOpen(false);
        setSaving(true);
        setError(null);
        setSuccess(null);

        try {
            await removeMenuFromSlot(slotId);
            setCurrentMenu(null);
            setDraftHtml("");
            setIsEditing(false);
            setSuccess("Menu removed from this future slot.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to delete menu.");
        } finally {
            setSaving(false);
        }
    };

    const seenPreviews = new Set<string>();
    const previousMenuOptions = previousMenus.reduce<
        { value: string; label: string }[]
    >((acc, m) => {
        const preview = stripHtmlTags(m.content);
        if (!preview || seenPreviews.has(preview)) return acc;
        seenPreviews.add(preview);
        acc.push({
            value: m.id,
            label: preview.length > 65 ? `${preview.slice(0, 65)}...` : preview,
        });
        return acc;
    }, []);

    return (
        <Box mt="lg">
            <Divider mb="md" color="rgba(45, 71, 57, 0.14)" />

            <Group justify="space-between" mb="sm">
                <Group gap="xs">
                    <UtensilsCrossed size={18} color="#2d4739" />
                    <Text fw={700} c="#2d4739">
                        Slot Menu
                    </Text>
                </Group>

                {isPastSlot && (
                    <Badge
                        variant="light"
                        color="gray"
                        leftSection={<Lock size={12} />}
                        style={{ backgroundColor: "#ece8df", color: "#5c6660" }}
                    >
                        Past slot (locked)
                    </Badge>
                )}
            </Group>

            {error && (
                <Alert color="red" variant="light" mb="sm" radius="md" role="alert">
                    {error}
                </Alert>
            )}
            {success && (
                <Alert color="green" variant="light" mb="sm" radius="md">
                    {success}
                </Alert>
            )}

            {loading ? (
                <Center py="md">
                    <Loader size="sm" color="#2d4739" />
                </Center>
            ) : isEditing && !isPastSlot ? (
                <Stack gap="sm">
                    {previousMenuOptions.length > 0 && (
                        <Select
                            label="Reuse a previous menu (optional)"
                            placeholder="Choose a previously created menu"
                            clearable
                            leftSection={<History size={16} color="#2d4739" />}
                            data={previousMenuOptions}
                            value={selectedPreviousMenuId}
                            onChange={handleSelectPreviousMenu}
                            disabled={saving}
                        />
                    )}

                    <MenuRichTextEditor value={draftHtml} onChange={setDraftHtml} disabled={saving} />

                    <Text size="xs" c="dimmed">
                        Changes apply exclusively to this meal slot. Other slots sharing the original menu will
                        not be affected.
                    </Text>

                    <Group justify="flex-end" gap="xs">
                        <Button
                            size="xs"
                            variant="outline"
                            color="#2d4739"
                            disabled={saving}
                            onClick={() => {
                                setIsEditing(false);
                                setError(null);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="xs"
                            color="#2d4739"
                            loading={saving}
                            leftSection={<Save size={15} />}
                            onClick={handleSave}
                        >
                            Save Menu
                        </Button>
                    </Group>
                </Stack>
            ) : currentMenu ? (
                <Box>
                    <Box
                        p="md"
                        className="mh-menu-content"
                        style={{
                            borderRadius: 12,
                            backgroundColor: "#faf8f4",
                            border: "1px solid rgba(45, 71, 57, 0.15)",
                            color: "#1e2b24",
                            fontSize: "0.95rem",
                            lineHeight: 1.6,
                        }}
                        dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(currentMenu.content),
                        }}
                    />

                    {!isPastSlot && (
                        <Group justify="flex-end" gap="xs" mt="sm">
                            <Button
                                size="xs"
                                variant="outline"
                                color="#2d4739"
                                leftSection={<Edit3 size={15} />}
                                onClick={handleStartEdit}
                                disabled={saving}
                            >
                                Edit / Reuse Menu
                            </Button>
                            <Button
                                size="xs"
                                variant="outline"
                                color="red"
                                leftSection={<Trash2 size={15} />}
                                onClick={() => setConfirmDeleteOpen(true)}
                                disabled={saving}
                            >
                                Delete Menu
                            </Button>
                        </Group>
                    )}
                </Box>
            ) : (
                <Group
                    justify="space-between"
                    p="md"
                    style={{
                        borderRadius: 12,
                        backgroundColor: "#faf8f4",
                        border: "1px dashed rgba(45, 71, 57, 0.25)",
                    }}
                >
                    <Text size="sm" c="dimmed">
                        No menu defined for this slot yet.
                    </Text>
                    {!isPastSlot && (
                        <Button size="xs" color="#2d4739" onClick={handleStartEdit}>
                            Define Menu
                        </Button>
                    )}
                </Group>
            )}

            <Modal
                opened={confirmDeleteOpen}
                onClose={() => setConfirmDeleteOpen(false)}
                title="Delete Slot Menu?"
                centered
            >
                <Text size="sm" mb="md">
                    Are you sure you want to remove the menu from this future slot? Hikers will no longer see
                    a menu for this service.
                </Text>
                <Group justify="flex-end" gap="xs">
                    <Button variant="default" size="xs" onClick={() => setConfirmDeleteOpen(false)}>
                        Cancel
                    </Button>
                    <Button color="red" size="xs" onClick={handleDelete}>
                        Delete
                    </Button>
                </Group>
            </Modal>
        </Box>
    );
}