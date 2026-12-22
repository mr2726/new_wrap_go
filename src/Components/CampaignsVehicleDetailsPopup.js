import { useEffect, useState } from "react";
import { getCampaignVehicleAssignments } from "../data/service";
import "../App.css";
import { getVehicleCampaignDates } from "../data/campaignDates";

const formatDate = (date) =>
    date ? date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "—";

function CampaignsVehicleDetailsPopup({ campaign, onClose }) {
    const [filledSlots, setFilledSlots] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;
        if (!campaign?.id) return;

        const fetchData = async () => {
            setLoading(true);
            setFilledSlots([]);
            const { data, error } = await getCampaignVehicleAssignments([campaign.id], undefined, false);
            if (error) console.error("Campaign vehicle fetch error:", error.message);
            if (mounted) {
                setFilledSlots(data || []);
                setLoading(false);
            }
        };

        fetchData();
        return () => { mounted = false; };
    }, [campaign?.id]);

    const total = campaign?.economValue || 0;
    const budgetPerVehicle = total > 0
        ? Math.round((parseFloat(campaign?.budget) || 0) / total)
        : 0;
    // filled driver slots + empty slots to reach economValue total
    const allSlots = [
        ...filledSlots,
        ...Array.from({ length: Math.max(0, total - filledSlots.length) }, () => null),
    ];

    return (
        <div className="modal" onClick={onClose}>
            <div className="vdp-modal" onClick={(e) => e.stopPropagation()}>

                <div className="vdp-modal__header">
                    <div className="vdp-modal__header-left">
                        <p className="vdp-modal__eyebrow">Campaign Details</p>
                        <h2 className="vdp-modal__title">{campaign?.name || "—"}</h2>
                    </div>
                    <button className="vdp-modal__close" onClick={onClose}>✕</button>
                </div>

                <div className="vdp-modal__stats">
                    <div className="vdp-modal__stat">
                        <p className="vdp-modal__stat-label">City</p>
                        <p className="vdp-modal__stat-value">{campaign?.city || "—"}</p>
                    </div>
                    <div className="vdp-modal__stat-divider" />
                    <div className="vdp-modal__stat">
                        <p className="vdp-modal__stat-label">Vehicles</p>
                        <p className="vdp-modal__stat-value">
                            {filledSlots.length}
                            <span className="vdp-modal__stat-secondary"> / {total}</span>
                        </p>
                    </div>
                    <div className="vdp-modal__stat-divider" />
                    <div className="vdp-modal__stat">
                        <p className="vdp-modal__stat-label">Per vehicle</p>
                        <p className="vdp-modal__stat-value">
                            {budgetPerVehicle.toLocaleString("en-US")}
                            <span className="vdp-modal__stat-secondary"> AMD</span>
                        </p>
                    </div>
                </div>

                <div className="vdp-modal__list-header">
                    <p className="vdp-modal__list-title">Vehicle slots</p>
                    {!loading && (
                        <span className="vdp-modal__list-badge">
                            {filledSlots.length} / {total} filled
                        </span>
                    )}
                </div>

                {loading ? (
                    <div className="vdp-modal__state">
                        <div className="vdp-modal__spinner" />
                        <p>Loading…</p>
                    </div>
                ) : (
                    <div className="vdp-modal__list">
                        <div className="vdp-table__head">
                            <span>Vehicle</span>
                            <span>City</span>
                            <span>Dates</span>
                            <span>Budget</span>
                            <span>Status</span>
                        </div>
                        {allSlots.map((slot, index) => {
                            const hasActiveDriver = !!slot?.driverEmail;
                            const hasVehicle = !!slot?.vehicle;
                            const vehicleLabel = hasVehicle
                                ? [slot.vehicle.year, slot.vehicle.mark, slot.vehicle.model].filter(Boolean).join(" ")
                                : hasActiveDriver
                                    ? `Driver: ${slot.driverEmail}`
                                    : null;
                            const status = hasActiveDriver ? "live" : "in process";
                            const { start, end } = getVehicleCampaignDates(campaign, slot?.vehicle);

                            return (
                                <div
                                    key={index}
                                    className={`vdp-table__row${hasActiveDriver ? "" : " vdp-table__row--empty"}`}
                                >
                                    <span className="vdp-table__vehicle">
                                        {vehicleLabel || (
                                            <span className="vdp-table__no-vehicle">There is no vehicles</span>
                                        )}
                                    </span>
                                    <span className="vdp-table__city">{campaign?.city || "—"}</span>
                                    <span className="vdp-table__dates">{formatDate(start)} — {formatDate(end)}</span>
                                    <span className="vdp-table__budget">
                                        {budgetPerVehicle.toLocaleString("en-US")}
                                        <span className="vdp-table__currency"> AMD</span>
                                    </span>
                                    <span className="vdp-table__status">
                                        <span className={`status status--${status.replace(/\s+/g, "-")}`}>
                                            {status}
                                        </span>
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default CampaignsVehicleDetailsPopup;
