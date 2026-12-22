import {
    getCampaignDateRange,
    getCampaignDaysRemaining,
    getCampaignProgressPercent,
    getFleetDriverContractState,
    getOriginalCampaignStartDate,
    getVehicleCampaignDates,
} from "./campaignDates";

const date = (year, month, day) => new Date(year, month - 1, day);

test("each vehicle starts on its own wrap date and ignores campaign-wide dates", () => {
    const campaign = {
        created_at: "2025-01-01",
        original_start_at: "2025-01-08",
        effective_start_at: "2025-01-10",
        actual_wrap_at: "2025-01-12",
        duration: "3m",
    };
    expect(getVehicleCampaignDates(campaign, { wraped_at: "2025-02-15" })).toEqual({
        start: date(2025, 2, 15),
        end: date(2025, 5, 15),
    });
    expect(getVehicleCampaignDates(campaign, { wraped_at: "2025-03-20T12:30:00" })).toEqual({
        start: date(2025, 3, 20),
        end: date(2025, 6, 20),
    });
    expect(getVehicleCampaignDates(campaign, { wraped_at: null })).toEqual({ start: null, end: null });
    expect(getVehicleCampaignDates(campaign, { wraped_at: "2025-02-31" })).toEqual({ start: null, end: null });
    expect(getCampaignDateRange(campaign)).toEqual({ start: null, end: null });
});

test("campaign range spans the earliest start and latest end among wrapped vehicles only", () => {
    const campaign = {
        duration: "3m",
        vehicles: [
            { wraped_at: "2025-03-20" },
            null,
            { wraped_at: "2025-02-15" },
            { wraped_at: "invalid" },
        ],
    };
    expect(getCampaignDateRange(campaign)).toEqual({
        start: date(2025, 2, 15),
        end: date(2025, 6, 20),
    });
    expect(getCampaignProgressPercent(campaign, date(2025, 2, 15))).toBe(0);
    expect(getCampaignProgressPercent(campaign, date(2025, 6, 21))).toBe(100);
    expect(getCampaignDaysRemaining(campaign, date(2025, 6, 20))).toBe(0);
});

test("months clamp to the last valid day and custom numeric durations are months", () => {
    expect(getVehicleCampaignDates({ duration: "1m" }, { wraped_at: "2024-01-31" }).end).toEqual(date(2024, 2, 29));
    expect(getVehicleCampaignDates({ duration: 1 }, { wraped_at: "2025-01-31" }).end).toEqual(date(2025, 2, 28));
    expect(getVehicleCampaignDates({ duration: "6m" }, { wraped_at: "2024-08-31" }).end).toEqual(date(2025, 2, 28));
    expect(getVehicleCampaignDates({ duration: "2w" }, { wraped_at: "2025-01-01" }).end).toEqual(date(2025, 1, 15));
    expect(getVehicleCampaignDates({ duration: "3d" }, { wraped_at: "2025-01-01" }).end).toEqual(date(2025, 1, 4));
    expect(getVehicleCampaignDates({ duration: null }, { wraped_at: "2025-01-01" })).toEqual({
        start: date(2025, 1, 1), end: null,
    });
});

test("planned dates remain separate from actual campaign dates", () => {
    expect(getOriginalCampaignStartDate({ created_at: "2025-01-01" })).toEqual(date(2025, 1, 8));
    expect(getOriginalCampaignStartDate({ original_start_at: "2025-02-01" })).toEqual(date(2025, 2, 1));
    expect(getCampaignDateRange({ original_start_at: "2025-02-01", duration: "3m" })).toEqual({ start: null, end: null });
});

test("fleet locks a contract without a known start or duration and unlocks only when the driver finishes", () => {
    const driver = { contractid: 10 };
    const contract = { id: 10, duration: "3m", status: "completed" };
    const vehicle = { wraped_at: "2025-02-15" };
    expect(getFleetDriverContractState(driver, contract, {}, date(2025, 6, 1))).toEqual({
        hasContract: true, completed: false, canChange: false,
    });
    expect(getFleetDriverContractState(driver, {}, vehicle, date(2025, 6, 1)).canChange).toBe(false);
    expect(getFleetDriverContractState(driver, contract, vehicle, date(2025, 5, 14)).canChange).toBe(false);
    expect(getFleetDriverContractState(driver, contract, vehicle, date(2025, 5, 15))).toEqual({
        hasContract: true, completed: true, canChange: true,
    });
    expect(getFleetDriverContractState({ contractid: null }, contract, vehicle).canChange).toBe(true);
});
