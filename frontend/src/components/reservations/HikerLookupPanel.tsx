import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useState } from "react";
import { searchHikers, type HikerSearchResultDTO } from "../../api/userAPI";
import HikerCreateForm from "./HikerCreateForm";

interface HikerLookupPanelProps {
  selectedHiker: HikerSearchResultDTO | null;
  onSelectHiker: (hiker: HikerSearchResultDTO | null) => void;
}

function isTemporaryHiker(hiker: HikerSearchResultDTO): boolean {
  return (
    hiker.firebase_uid.startsWith("temp-") ||
    hiker.email.endsWith("@temporary.local")
  );
}

function HikerLookupPanel({
  selectedHiker,
  onSelectHiker,
}: HikerLookupPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<HikerSearchResultDTO[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [createMode, setCreateMode] = useState<"none" | "temporary" | "full">(
    "none",
  );
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [visible, { toggle }] = useDisclosure(false);

  const isCreateOpen = createMode !== "none";
  const hasSelectedHiker = selectedHiker !== null;

  function openCreateMode(target: "temporary" | "full") {
    setSearchQuery("");
    setSearchResults([]);
    setSearchError("");
    setCreateMode((mode) => (mode === target ? "none" : target));
  }

  async function handleSearch() {
    setSearchError("");
    if (!searchQuery.trim()) {
      setSearchError("Enter a name, email, or phone number to search.");
      return;
    }

    setSearching(true);
    try {
      const results = await searchHikers(searchQuery.trim());
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError(
          "No hikers found. You can create a temporary or full hiker profile below.",
        );
      }
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <Stack gap="sm">
      <Text fw={600} size="sm" c="var(--mh-text-label)">
        1. Find or create hiker
      </Text>

      <Group align="flex-end" gap="sm" wrap="nowrap">
        <TextInput
          placeholder="Search by name, email, or phone..."
          value={searchQuery}
          disabled={isCreateOpen}
          onChange={(e) => setSearchQuery(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSearch();
            }
          }}
          style={{ flex: 1 }}
        />
        <Button
          type="button"
          loading={searching}
          disabled={isCreateOpen}
          onClick={() => void handleSearch()}
        >
          Search
        </Button>
      </Group>

      {searchError && (
        <Alert color="gray" variant="light" py="xs">
          {searchError}
        </Alert>
      )}

      {searchResults.length > 0 && (
        <Stack gap={6}>
          {searchResults.map((hiker) => {
            const temp = isTemporaryHiker(hiker);
            const isSelected = selectedHiker?.id === hiker.id;
            return (
              <UnstyledButton
                key={hiker.id}
                type="button"
                onClick={() => {
                  onSelectHiker(isSelected ? null : hiker);
                  setGeneratedPassword("");
                }}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "var(--mantine-radius-sm)",
                  border: isSelected
                    ? "2px solid var(--mh-brand)"
                    : "1px solid var(--mh-border-input)",
                  backgroundColor: isSelected
                    ? "var(--mh-bg-accent)"
                    : "var(--mh-bg-surface)",
                  color: "var(--mh-text-primary)",
                }}
              >
                <Group justify="space-between" gap="xs" wrap="wrap">
                  <Group gap="xs">
                    <Text fw={700} size="sm">
                      {hiker.name} {hiker.surname}
                    </Text>
                    {!temp && (
                      <Text size="sm" c="var(--mh-text-muted)">
                        {hiker.email}
                      </Text>
                    )}
                    {hiker.mobile_number && (
                      <Text size="sm" c="var(--mh-text-muted)">
                        {hiker.mobile_number}
                      </Text>
                    )}
                  </Group>
                  {temp && (
                    <Badge variant="light" color="forest" size="sm">
                      Temporary
                    </Badge>
                  )}
                </Group>
              </UnstyledButton>
            );
          })}
        </Stack>
      )}

      <Group gap="sm" wrap="wrap">
        <Button
          type="button"
          variant="light"
          disabled={hasSelectedHiker}
          onClick={() => openCreateMode("temporary")}
        >
          + Quick temporary hiker
        </Button>
        <Button
          type="button"
          variant="light"
          disabled={hasSelectedHiker}
          onClick={() => openCreateMode("full")}
        >
          + Create full hiker account
        </Button>
      </Group>

      {createMode !== "none" && (
        <HikerCreateForm
          key={createMode}
          mode={createMode}
          onCreated={(hiker, password) => {
            onSelectHiker(hiker);
            setGeneratedPassword(password ?? "");
            setCreateMode("none");
          }}
          onCancel={() => setCreateMode("none")}
        />
      )}

      {selectedHiker && (
        <Paper
          withBorder
          p="sm"
          radius="sm"
          bg="var(--mh-bg-accent)"
          style={{
            borderColor: "var(--mh-border-accent)",
            color: "var(--mh-text-heading)",
          }}
        >
          <Stack gap="xs">
            <Group justify="space-between" align="center" gap="sm" wrap="wrap">
              <Text size="sm">
                <Text component="span" fw={700}>
                  Selected hiker:
                </Text>{" "}
                {selectedHiker.name} {selectedHiker.surname}{" "}
                {isTemporaryHiker(selectedHiker)
                  ? "(Temporary profile)"
                  : `(${selectedHiker.email})`}
              </Text>
              <Button
                type="button"
                variant="subtle"
                size="xs"
                onClick={() => {
                  onSelectHiker(null);
                  setGeneratedPassword("");
                }}
              >
                Clear
              </Button>
            </Group>
            {generatedPassword && (
              <Group align="center" gap="sm" wrap="wrap">
                <Text size="sm" fw={600}>
                  Generated password:
                </Text>
                <PasswordInput
                  aria-label="Generated password"
                  value={generatedPassword}
                  readOnly
                  visible={visible}
                  onVisibilityChange={toggle}
                  style={{ flex: 1, minWidth: 200 }}
                />
              </Group>
            )}
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}

export default HikerLookupPanel;
