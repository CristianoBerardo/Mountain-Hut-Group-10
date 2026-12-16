import { useCallback, useEffect, useState } from "react";
import { getAvailableSlots, getSlotDetails, getSlots, getUpcomingSlots } from "../api/slotAPI";
import { getActiveTables } from "../api/tableAPI";
import Navbar from "../components/Navbar";
import RepeatWeekForm from "../components/slots/RepeatWeekForm";
import SlotDetails from "../components/slots/SlotDetails";
import SlotForm from "../components/slots/SlotForm";
import SlotList, { type SlotCapacity } from "../components/slots/SlotList";
import type {
    MealSlotDTO,
    MealSlotDetailsDTO,
    RepeatWeeklyScheduleResponseDTO,
} from "../dto/SlotDTO";
import type { DiningTableDTO } from "../dto/TableDTO";
import "../styles/ManageSlots.css";

type View =
    | { kind: "create" }
    | { kind: "repeat-week" }
    | { kind: "details"; slotId: string }
    | { kind: "empty" };

/** GET /slots/upcoming, GET /slots, GET /slots/available and GET /tables?active=true */
async function fetchOverview() {
    const [upcomingSlots, allSlots, capacityRows, tables] = await Promise.all([
        getUpcomingSlots(),
        getSlots(),
        getAvailableSlots(),
        getActiveTables(),
    ]);
    const capacities: Record<string, SlotCapacity> = Object.fromEntries(
        capacityRows.map((c) => [
            c.meal_slot_id,
            { tables: c.active_tables_count, seats: c.total_capacity, booked: c.total_booked },
        ]),
    );
    return { upcomingSlots, allSlots, tables, capacities };
}

function ManageSlots() {
    const [upcomingSlots, setUpcomingSlots] = useState<MealSlotDTO[]>([]);
    const [allSlots, setAllSlots] = useState<MealSlotDTO[]>([]);
    const [capacities, setCapacities] = useState<Record<string, SlotCapacity>>({});
    const [tables, setTables] = useState<DiningTableDTO[]>([]);
    const [details, setDetails] = useState<MealSlotDetailsDTO | null>(null);
    const [view, setView] = useState<View>({ kind: "empty" });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const applyOverview = useCallback((data: Awaited<ReturnType<typeof fetchOverview>>) => {
        setUpcomingSlots(data.upcomingSlots);
        setAllSlots(data.allSlots);
        setTables(data.tables);
        setCapacities(data.capacities);
    }, []);

    const loadOverview = useCallback(
        async () => applyOverview(await fetchOverview()),
        [applyOverview],
    );

    useEffect(() => {
        fetchOverview()
            .then(applyOverview)
            .catch((err) => setError(err instanceof Error ? err.message : "Could not load slots"))
            .finally(() => setLoading(false));
    }, [applyOverview]);

    const loadDetails = useCallback(async (slotId: string) => {
        setDetails(await getSlotDetails(slotId));
    }, []);

    async function selectSlot(slotId: string) {
        setNotice("");
        setError("");
        setView({ kind: "details", slotId });
        setDetails(null);
        try {
            await loadDetails(slotId);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not load slot");
        }
    }

    function openCreate() {
        setNotice("");
        setError("");
        setView({ kind: "create" });
    }

    function openRepeatWeek() {
        setNotice("");
        setError("");
        setView({ kind: "repeat-week" });
    }

    async function handleCreated(slot: MealSlotDTO, warning?: string) {
        await loadOverview().catch(() => undefined);
        await selectSlot(slot.id);
        setNotice(warning ?? "Slot created.");
    }

    async function handleRepeated(result: RepeatWeeklyScheduleResponseDTO) {
        await loadOverview().catch(() => undefined);
        setView({ kind: "empty" });
        const createdCount = result.created_slots.length;
        const weeksCount = result.target_week_starts.length;
        const replacedNote =
            result.replaced_slots_count > 0
                ? ` (${result.replaced_slots_count} existing ${
                      result.replaced_slots_count === 1 ? "slot" : "slots"
                  } replaced)`
                : "";
        setNotice(
            `Copied ${createdCount} ${createdCount === 1 ? "slot" : "slots"} across ${weeksCount} ${
                weeksCount === 1 ? "week" : "weeks"
            }${replacedNote}.`,
        );
    }

    const selectedId = view.kind === "details" ? view.slotId : null;

    return (
        <div className="manage-slots-page">
            <Navbar />
            <main className="slots-page">
                <header className="slots-page-header">
                    <h1>Meal slots</h1>
                </header>

                {error && (
                    <p className="slots-error banner" role="alert">
                        {error}
                    </p>
                )}
                {notice && <p className="slots-info banner">{notice}</p>}

                {loading ? (
                    <p className="slots-empty">Loading…</p>
                ) : (
                    <div className="slots-layout">
                        <SlotList
                            slots={upcomingSlots}
                            capacities={capacities}
                            selectedId={selectedId}
                            onSelect={selectSlot}
                            onNew={openCreate}
                            onRepeatWeek={openRepeatWeek}
                        />

                        {view.kind === "create" && (
                            <SlotForm
                                tables={tables}
                                slots={allSlots}
                                onCreated={handleCreated}
                                onCancel={() => setView({ kind: "empty" })}
                                onTableCreated={(t) => setTables((prev) => [...prev, t])}
                            />
                        )}

                        {view.kind === "repeat-week" && (
                            <RepeatWeekForm
                                slots={allSlots}
                                capacities={capacities}
                                onRepeated={handleRepeated}
                                onCancel={() => setView({ kind: "empty" })}
                            />
                        )}

                        {view.kind === "details" &&
                            (details && details.slot.id === view.slotId ? (
                                <SlotDetails
                                    key={details.slot.id}
                                    details={details}
                                    tables={tables}
                                    onChanged={async () => {
                                        await Promise.all([loadDetails(view.slotId), loadOverview()]);
                                    }}
                                    onDeleted={async () => {
                                        setView({ kind: "empty" });
                                        setDetails(null);
                                        setNotice("Slot deleted.");
                                        await loadOverview().catch(() => undefined);
                                    }}
                                />
                            ) : (
                                <section className="slots-panel">
                                    <p className="slots-empty">Loading slot…</p>
                                </section>
                            ))}

                        {view.kind === "empty" && (
                            <section className="slots-panel slots-placeholder">
                                <p>Select a slot, create a new one, or repeat a weekly schedule.</p>
                            </section>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}

export default ManageSlots;
