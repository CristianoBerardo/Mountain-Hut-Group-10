import { CalendarPlus, Copy, Plus, Repeat, X } from "lucide-react";
import { useMemo, useState } from "react";
import { repeatWeeklySchedule } from "../../api/slotAPI";
import type { MealSlotDTO, RepeatWeeklyScheduleResponseDTO } from "../../dto/SlotDTO";
import {
    addDaysToDateKey,
    formatDate,
    formatTime,
    formatWeekRange,
    getAvailableSourceWeeks,
    getSlotsInWeek,
    getWeekStart,
    localDateKey,
    toDateKey,
} from "../../utils/slotFormat";
import type { SlotCapacity } from "./SlotList";

interface RepeatWeekFormProps {
    slots: MealSlotDTO[];
    capacities: Record<string, SlotCapacity>;
    onRepeated: (result: RepeatWeeklyScheduleResponseDTO) => Promise<void> | void;
    onCancel: () => void;
}

function RepeatWeekForm({ slots, capacities, onRepeated, onCancel }: RepeatWeekFormProps) {
    const sourceWeeks = useMemo(() => getAvailableSourceWeeks(slots), [slots]);
    const todayKey = localDateKey(new Date());
    const currentWeekStart = getWeekStart(todayKey);

    const defaultSourceWeek = useMemo(() => {
        const upcoming = sourceWeeks.find((w) => w.weekStart >= currentWeekStart);
        return upcoming?.weekStart ?? sourceWeeks[0]?.weekStart ?? "";
    }, [sourceWeeks, currentWeekStart]);

    const [sourceWeekStart, setSourceWeekStart] = useState(defaultSourceWeek);
    const [targetWeeks, setTargetWeeks] = useState<string[]>(() =>
        defaultSourceWeek ? [addDaysToDateKey(defaultSourceWeek, 7)] : [],
    );
    const [pickerDate, setPickerDate] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    const selectedSource = sourceWeeks.find((w) => w.weekStart === sourceWeekStart) ?? null;

    function handleSourceChange(nextSource: string) {
        setSourceWeekStart(nextSource);
        setError("");
        // Remove the new source week if it was already queued as a target.
        setTargetWeeks((prev) => prev.filter((w) => w !== nextSource));
    }

    function addTargetWeek(weekStart: string) {
        setError("");
        if (!sourceWeekStart) {
            setError("Select a source week first.");
            return;
        }
        if (weekStart === sourceWeekStart) {
            setError("Target week cannot be the same as the source week.");
            return;
        }
        if (targetWeeks.includes(weekStart)) {
            setError("That target week is already selected.");
            return;
        }
        setTargetWeeks((prev) => [...prev, weekStart].sort((a, b) => a.localeCompare(b)));
    }

    function handleAddFromDate() {
        if (!pickerDate) {
            setError("Choose a date within the target week.");
            return;
        }
        const normalizedWeekStart = getWeekStart(pickerDate);
        addTargetWeek(normalizedWeekStart);
        setPickerDate("");
    }

    function handleAddNextWeek() {
        const anchor =
            targetWeeks.length > 0
                ? targetWeeks[targetWeeks.length - 1]
                : sourceWeekStart || currentWeekStart;
        let candidate = addDaysToDateKey(anchor, 7);
        while (candidate === sourceWeekStart || targetWeeks.includes(candidate)) {
            candidate = addDaysToDateKey(candidate, 7);
        }
        addTargetWeek(candidate);
    }

    function removeTargetWeek(weekStart: string) {
        setError("");
        setTargetWeeks((prev) => prev.filter((w) => w !== weekStart));
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");

        if (!sourceWeekStart) {
            setError("Select a source week with at least one slot.");
            return;
        }
        if (targetWeeks.length === 0) {
            setError("Add at least one target week.");
            return;
        }

        setSaving(true);
        try {
            const result = await repeatWeeklySchedule({
                source_week_start: sourceWeekStart,
                target_week_starts: targetWeeks,
            });
            await onRepeated(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not repeat weekly schedule");
        } finally {
            setSaving(false);
        }
    }

    if (sourceWeeks.length === 0) {
        return (
            <section className="slots-panel repeat-week-form">
                <div className="repeat-week-header">
                    <h2>Repeat weekly schedule</h2>
                </div>
                <p className="slots-empty warn">
                    No slots exist yet. Create at least one slot before repeating a weekly schedule.
                </p>
                <div className="slot-form-actions">
                    <button type="button" className="slots-btn ghost" onClick={onCancel}>
                        Back
                    </button>
                </div>
            </section>
        );
    }

    return (
        <section className="slots-panel repeat-week-form">
            <div className="repeat-week-header">
                <h2>
                    <Repeat size={20} /> Repeat weekly schedule
                </h2>
                <p>
                    Copy all slots and active table assignments from one week into one or more
                    other weeks. Existing schedules without reservations are replaced; weeks with
                    reservations cannot be overwritten.
                </p>
            </div>

            <form onSubmit={handleSubmit}>
                <div className="slot-form-section repeat-week-first-section">
                    <div className="slot-form-section-title">
                        <h3>1. Source week</h3>
                        <p>Choose the configured week (Mon–Sun) you want to replicate.</p>
                    </div>

                    <label className="copy-from">
                        <span>
                            <Copy size={14} /> Copy schedule from
                        </span>
                        <select
                            aria-label="Source week"
                            value={sourceWeekStart}
                            onChange={(e) => handleSourceChange(e.target.value)}
                        >
                            {sourceWeeks.map((week) => (
                                <option key={week.weekStart} value={week.weekStart}>
                                    {week.label} ({week.slots.length}{" "}
                                    {week.slots.length === 1 ? "slot" : "slots"})
                                </option>
                            ))}
                        </select>
                    </label>

                    {selectedSource && (
                        <ul className="source-week-preview" aria-label="Slots in selected source week">
                            {selectedSource.slots.map((slot) => {
                                const cap = capacities[slot.id];
                                return (
                                    <li key={slot.id} className="source-week-preview-item">
                                        <span className="preview-date">
                                            {formatDate(toDateKey(slot.date))}
                                        </span>
                                        <span className="preview-time">
                                            {formatTime(slot.starts_at)} – {formatTime(slot.ends_at)}
                                        </span>
                                        <span className={`preview-tables ${cap ? "" : "warn"}`}>
                                            {cap
                                                ? `${cap.tables} ${cap.tables === 1 ? "table" : "tables"} · ${cap.seats} seats`
                                                : "No tables"}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>

                <div className="slot-form-section">
                    <div className="slot-form-section-title">
                        <h3>2. Target weeks</h3>
                        <p>
                            Pick any date in a week to add that Mon–Sun week, or add consecutive weeks.
                        </p>
                    </div>

                    <div className="target-week-controls">
                        <input
                            type="date"
                            aria-label="Date in target week"
                            value={pickerDate}
                            onChange={(e) => setPickerDate(e.target.value)}
                        />
                        <button
                            type="button"
                            className="slots-btn secondary small"
                            onClick={handleAddFromDate}
                            disabled={!pickerDate || saving}
                        >
                            <Plus size={15} /> Add week
                        </button>
                        <button
                            type="button"
                            className="slots-btn ghost small"
                            onClick={handleAddNextWeek}
                            disabled={saving}
                        >
                            <CalendarPlus size={15} /> Add next week
                        </button>
                    </div>

                    {targetWeeks.length === 0 ? (
                        <p className="slots-empty">No target weeks selected yet.</p>
                    ) : (
                        <ul className="target-weeks-list" aria-label="Selected target weeks">
                            {targetWeeks.map((weekStart) => {
                                const existing = getSlotsInWeek(slots, weekStart);
                                const hasBookings = existing.some(
                                    (s) => (capacities[s.id]?.booked ?? 0) > 0,
                                );
                                return (
                                    <li
                                        key={weekStart}
                                        className={`target-week-card ${
                                            hasBookings ? "conflict" : existing.length > 0 ? "replace" : ""
                                        }`}
                                    >
                                        <div className="target-week-info">
                                            <span className="target-week-range">
                                                {formatWeekRange(weekStart)}
                                            </span>
                                            {hasBookings ? (
                                                <span className="target-week-note error">
                                                    Has existing slots with reservations (cannot be replaced)
                                                </span>
                                            ) : existing.length > 0 ? (
                                                <span className="target-week-note warn">
                                                    Replaces {existing.length} existing{" "}
                                                    {existing.length === 1 ? "slot" : "slots"} (no
                                                    reservations detected)
                                                </span>
                                            ) : (
                                                <span className="target-week-note">
                                                    Empty week · {selectedSource?.slots.length ?? 0}{" "}
                                                    slots will be created
                                                </span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            aria-label={`Remove week ${formatWeekRange(weekStart)}`}
                                            onClick={() => removeTargetWeek(weekStart)}
                                            disabled={saving}
                                        >
                                            <X size={16} />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>

                {error && (
                    <p className="slots-error" role="alert">
                        {error}
                    </p>
                )}

                <div className="slot-form-actions">
                    <button
                        type="button"
                        className="slots-btn ghost"
                        onClick={onCancel}
                        disabled={saving}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="slots-btn primary"
                        disabled={saving || targetWeeks.length === 0}
                    >
                        {saving
                            ? "Copying schedule…"
                            : `Copy to ${targetWeeks.length} ${
                                  targetWeeks.length === 1 ? "week" : "weeks"
                              }`}
                    </button>
                </div>
            </form>
        </section>
    );
}

export default RepeatWeekForm;
