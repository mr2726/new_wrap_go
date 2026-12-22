import { render, screen } from "@testing-library/react";
import CampaignsVehicleDetailsPopup from "./CampaignsVehicleDetailsPopup";
import CampaignTable from "./CampaignTable";
import AnaliticsTable from "./AnaliticsTable";
import { getCampaignVehicleAssignments } from "../data/service";
import en from "../data/data.json";

jest.mock("../data/service", () => ({
    getCampaignVehicleAssignments: jest.fn(),
}));

test("renders individual dates for each assigned driver and empty slots have no dates", async () => {
    getCampaignVehicleAssignments.mockResolvedValue({
        data: [
            { driverEmail: "a@example.com", vehicle: { mark: "Toyota", model: "Corolla", wraped_at: "2025-02-15" } },
            { driverEmail: "b@example.com", vehicle: { mark: "Honda", model: "Civic", wraped_at: "2025-03-20" } },
            { driverEmail: "c@example.com", vehicle: { mark: "Ford", model: "Focus", wraped_at: null } },
        ],
        error: null,
    });
    render(<CampaignsVehicleDetailsPopup campaign={{
        id: 1, name: "Campaign", city: "Yerevan", economValue: 4, duration: "3m",
        actual_wrap_at: "2025-01-01", created_at: "2025-01-01",
    }} onClose={jest.fn()} />);

    expect(await screen.findByText("Feb 15, 2025 — May 15, 2025")).toBeInTheDocument();
    expect(screen.getByText("Mar 20, 2025 — Jun 20, 2025")).toBeInTheDocument();
    expect(screen.getAllByText("— — —")).toHaveLength(2);
    expect(screen.getByText("There is no vehicles")).toBeInTheDocument();
    expect(getCampaignVehicleAssignments).toHaveBeenCalledWith([1], undefined, false);
});

test("overview and analytics show the campaign range without using campaign creation dates", () => {
    const campaign = {
        id: 1, name: "Campaign", city: "Yerevan", status: "live", duration: "3m",
        created_at: "2025-01-01", budget: 0, driverCount: 2, economValue: 3,
        vehicles: [{ wraped_at: "2025-03-20" }, { wraped_at: "2025-02-15" }],
    };
    const { unmount } = render(<CampaignTable data={[campaign]} pageData={en.content.overview.campaignTable} />);
    expect(screen.getByText("Feb 15, 2025 - Jun 20, 2025")).toBeInTheDocument();
    unmount();

    render(<AnaliticsTable data={[campaign]} pageData={en.content.analitics.table} page="active" />);
    expect(screen.getByText("15/02/2025 - 20/06/2025")).toBeInTheDocument();
});
