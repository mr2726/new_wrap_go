import { getCampaignVehicleAssignments } from "./service";
import { supabase } from "./supabase";

jest.mock("./supabase", () => ({ supabase: { from: jest.fn() } }));

const signed = [
    { contract_id: 10, driver_email: " B@Example.com " },
    { contract_id: 10, driver_email: "a@example.com" },
    { contract_id: 20, driver_email: "c@example.com" },
];

const setup = ({ drivers = [], emailVehicles = [], inviteVehicles = [], emailError = null, archived = [] } = {}) => {
    const calls = [];
    supabase.from.mockImplementation((table) => {
        const query = { table };
        calls.push(query);
        const chain = {
            select: (columns) => { query.columns = columns; return chain; },
            in: (column, values) => { query.column = column; query.values = values; return chain; },
            or: (filter) => { query.filter = filter; return chain; },
            eq: () => chain,
            order: () => chain,
            then: (resolve, reject) => {
                let data = [];
                if (table === "fleet_signed_contracts") data = query.columns.includes("wraped_at") ? archived : signed;
                if (table === "drivers") data = drivers;
                if (table === "vehicles") data = query.column === "invite_code" ? inviteVehicles : emailVehicles;
                return Promise.resolve({ data, error: table === "vehicles" && query.filter ? emailError : null }).then(resolve, reject);
            },
        };
        return chain;
    });
    return calls;
};

test("matches drivers by email and campaign, preserving slot order and using invite codes before email fallback", async () => {
    const calls = setup({
        drivers: [
            { contractid: 10, email: "A@EXAMPLE.COM", carid: "A1" },
            { contractid: 20, email: "b@example.com", carid: "OTHER" },
            { contractid: 10, email: "b@example.com", carid: "B1" },
        ],
        emailVehicles: [
            { signeddriveremail: "B@example.com", invite_code: "OLD", wraped_at: "2025-01-01" },
            { signeddriveremail: "C@example.com", invite_code: "C1", wraped_at: "2025-03-01" },
        ],
        inviteVehicles: [
            { invite_code: "A1", wraped_at: "2025-02-01" },
            { invite_code: "B1", wraped_at: "2025-02-15" },
        ],
    });
    const result = await getCampaignVehicleAssignments([10, 20]);

    expect(result.error).toBeNull();
    expect(result.data).toEqual([
        { campaignId: 10, driverEmail: "b@example.com", vehicle: { invite_code: "B1", wraped_at: "2025-02-15" } },
        { campaignId: 10, driverEmail: "a@example.com", vehicle: { invite_code: "A1", wraped_at: "2025-02-01" } },
        { campaignId: 20, driverEmail: "c@example.com", vehicle: { signeddriveremail: "C@example.com", invite_code: "C1", wraped_at: "2025-03-01" } },
    ]);
    expect(calls.find((call) => call.table === "vehicles" && call.filter).columns).toContain("wraped_at");
    expect(calls.find((call) => call.table === "vehicles" && call.column).values).toEqual(["A1", "OTHER", "B1"]);
    expect(calls.find((call) => call.table === "vehicles" && call.filter).filter).toContain("b@example.com");
});

test("still returns slots and invite matches when the email vehicle lookup fails", async () => {
    setup({
        drivers: [{ contractid: 10, email: "b@example.com", carid: "B1" }],
        inviteVehicles: [{ invite_code: "B1", wraped_at: "2025-02-15" }],
        emailError: { message: "email lookup failed" },
    });
    const result = await getCampaignVehicleAssignments([10], [signed[0], signed[1]]);

    expect(result.data).toEqual([
        { campaignId: 10, driverEmail: "b@example.com", vehicle: { invite_code: "B1", wraped_at: "2025-02-15" } },
        { campaignId: 10, driverEmail: "a@example.com", vehicle: null },
    ]);
    expect(result.error).toEqual({ message: "email lookup failed" });
});

test("archived wrap dates take precedence for the old campaign and do not replace active slots in the popup", async () => {
    setup({
        drivers: [{ contractid: 20, email: "b@example.com", carid: "B1" }],
        inviteVehicles: [{ invite_code: "B1", wraped_at: "2025-05-01" }],
        archived: [{ contract_id: 10, driver_email: "b@example.com", wraped_at: "2025-02-15" }],
    });
    const result = await getCampaignVehicleAssignments([10, 20], [signed[0]]);
    expect(result.data[0].vehicle.wraped_at).toBe("2025-02-15");

    const popup = await getCampaignVehicleAssignments([10, 20], [], false);
    expect(popup.data).toEqual([]);
});
