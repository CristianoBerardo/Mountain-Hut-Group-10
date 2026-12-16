import {
  Alert,
  Button,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import {
  createHikerByEmployee,
  type HikerSearchResultDTO,
} from "../../api/userAPI";

interface HikerCreateFormProps {
  mode: "temporary" | "full";
  onCreated: (hiker: HikerSearchResultDTO, generatedPassword?: string) => void;
  onCancel: () => void;
}

function HikerCreateForm({ mode, onCreated, onCancel }: HikerCreateFormProps) {
  const [name, setName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate() {
    setError("");

    if (!name.trim()) {
      setError("Name is required.");
      return;
    }

    if (
      mode === "full" &&
      (!surname.trim() || !email.trim() || !phone.trim())
    ) {
      setError(
        "Name, surname, email, and phone are required for a full account.",
      );
      return;
    }

    setCreating(true);
    try {
      const response =
        mode === "temporary"
          ? await createHikerByEmployee({
              mode: "temporary",
              name: name.trim(),
              mobile_number: phone.trim() || undefined,
            })
          : await createHikerByEmployee({
              mode: "full",
              name: name.trim(),
              surname: surname.trim(),
              email: email.trim(),
              mobile_number: phone.trim(),
              notes: notes.trim() || undefined,
              emergency_contact: emergencyContact.trim() || undefined,
            });

      onCreated(response.hiker, response.generatedPassword);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <Paper
      withBorder
      p="md"
      radius="sm"
      bg="var(--mh-bg-page)"
      style={{ borderColor: "var(--mh-border)" }}
    >
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <TextInput
            label="Name"
            withAsterisk
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />

          {mode === "full" && (
            <>
              <TextInput
                label="Surname"
                withAsterisk
                value={surname}
                onChange={(e) => setSurname(e.currentTarget.value)}
              />
              <TextInput
                label="Email"
                type="email"
                withAsterisk
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
              />
            </>
          )}

          <TextInput
            label={mode === "full" ? "Phone" : "Phone (optional)"}
            type="tel"
            withAsterisk={mode === "full"}
            value={phone}
            onChange={(e) => setPhone(e.currentTarget.value)}
          />

          {mode === "full" && (
            <>
              <TextInput
                label="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.currentTarget.value)}
              />
              <TextInput
                label="Emergency contact (optional)"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.currentTarget.value)}
              />
            </>
          )}
        </SimpleGrid>

        {error && (
          <Alert color="red" variant="light" role="alert">
            {error}
          </Alert>
        )}

        <Group gap="sm">
          <Button
            type="button"
            loading={creating}
            onClick={() => void handleCreate()}
          >
            {mode === "temporary"
              ? "Save temporary hiker"
              : "Create full account"}
          </Button>
          <Button type="button" variant="default" onClick={onCancel}>
            Cancel
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

export default HikerCreateForm;
