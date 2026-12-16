import { Button, Group, Paper, Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

export interface SummaryRow {
  label: string;
  value: ReactNode;
  fullWidth?: boolean;
}

interface ReservationConfirmationCardProps {
  title: string;
  subtitle: ReactNode;
  rows: SummaryRow[];
  actionLabel: string;
  onAction: () => void;
}

function ReservationConfirmationCard({
  title,
  subtitle,
  rows,
  actionLabel,
  onAction,
}: ReservationConfirmationCardProps) {
  return (
    <Paper
      withBorder
      radius="md"
      p={{ base: "lg", sm: 36 }}
      maw={540}
      mx="auto"
      bg="var(--mh-bg-surface)"
      aria-live="polite"
      style={{
        borderColor: "var(--mh-border)",
        boxShadow: "var(--mh-shadow-card)",
      }}
    >
      <Stack gap="lg" ta="left">
        <div>
          <Title order={1} fz={32} c="var(--mh-text-heading)">
            {title}
          </Title>
          <Text c="var(--mh-text-muted)" mt={6}>
            {subtitle}
          </Text>
        </div>

        <Paper
          p="md"
          radius="md"
          bg="var(--mh-bg-accent)"
          style={{ border: "1px solid var(--mh-border-accent)" }}
        >
          <Stack gap="xs">
            {rows.map((row) =>
              row.fullWidth ? (
                <Stack key={row.label} gap={4}>
                  <Text c="var(--mh-text-muted)" size="sm">
                    {row.label}
                  </Text>
                  <Text fw={600} c="var(--mh-text-heading)" size="sm">
                    {row.value}
                  </Text>
                </Stack>
              ) : (
                <Group
                  key={row.label}
                  justify="space-between"
                  align="flex-start"
                  gap="md"
                >
                  <Text c="var(--mh-text-muted)" size="sm">
                    {row.label}
                  </Text>
                  <Text
                    fw={600}
                    c="var(--mh-text-heading)"
                    size="sm"
                    ta="right"
                  >
                    {row.value}
                  </Text>
                </Group>
              ),
            )}
          </Stack>
        </Paper>

        <Button size="lg" fullWidth onClick={onAction}>
          {actionLabel}
        </Button>
      </Stack>
    </Paper>
  );
}

export default ReservationConfirmationCard;
