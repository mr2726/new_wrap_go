import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import mapboxgl from "mapbox-gl";
import Map from "./MapBox";
import {
  getActiveZone, getCampaignNamesByOwner, getDriversByContractIds, getFleetSignedContractsByContractIds,
  getLatestDriverLocationsByEmails, getUser, getVehicleImagesBySignedDriverEmails,
  removeRealtimeChannel, subscribeToDriversAndCampaigns,
} from "../data/service";

jest.mock("mapbox-gl", () => ({
  __esModule: true,
  default: {
    Map: jest.fn(),
    Marker: jest.fn(),
  },
}));
jest.mock("../data/service", () => ({
  getActiveZone: jest.fn(),
  getCampaignNamesByOwner: jest.fn(),
  getDriversByContractIds: jest.fn(),
  getFleetSignedContractsByContractIds: jest.fn(),
  getLatestDriverLocationsByEmails: jest.fn(),
  getUser: jest.fn(),
  getVehicleImagesBySignedDriverEmails: jest.fn(),
  removeRealtimeChannel: jest.fn(),
  subscribeToDriversAndCampaigns: jest.fn(),
}));

const result = (data) => ({ data, error: null });
let markers;

beforeEach(() => {
  jest.clearAllMocks();
  markers = [];
  mapboxgl.Map.mockImplementation(() => ({
    on: jest.fn(), off: jest.fn(), remove: jest.fn(), resize: jest.fn(),
    isStyleLoaded: jest.fn(() => false), setStyle: jest.fn(), getCanvas: jest.fn(() => ({ style: {} })),
  }));
  mapboxgl.Marker.mockImplementation(({ element }) => {
    const marker = { element, setLngLat: jest.fn(), addTo: jest.fn(), remove: jest.fn() };
    marker.setLngLat.mockReturnValue(marker);
    marker.addTo.mockReturnValue(marker);
    markers.push(marker);
    return marker;
  });
  getUser.mockResolvedValue(result({ user: { id: "owner" } }));
  getCampaignNamesByOwner.mockResolvedValue(result([{ id: 3, name: "Bug Testing Company" }]));
  getActiveZone.mockResolvedValue(result([]));
  getDriversByContractIds.mockResolvedValue(result([{ id: 1, email: "other@example.com", contractid: 3, lat: 39, lan: 43 }]));
  getFleetSignedContractsByContractIds.mockResolvedValue(result([{ contract_id: 3, driver_email: "az@gmail.com" }]));
  getLatestDriverLocationsByEmails.mockResolvedValue(result([
    { driver_email: "az@gmail.com", latitude: 40.2054394, longitude: 44.5336077 },
  ]));
  getVehicleImagesBySignedDriverEmails.mockResolvedValue(result([]));
  subscribeToDriversAndCampaigns.mockReturnValue("channel");
});

test("renders the database coordinates even when another linked driver already has a marker", async () => {
  const { unmount } = render(<Map />);

  await waitFor(() => expect(markers.some((marker) =>
    marker.setLngLat.mock.calls.some(([coords]) => coords[0] === 44.5336077 && coords[1] === 40.2054394)
  )).toBe(true));
  expect(getLatestDriverLocationsByEmails).toHaveBeenCalledWith(["other@example.com", "az@gmail.com"]);
  expect(markers.some((marker) =>
    marker.setLngLat.mock.calls.some(([coords]) => coords[0] === 43 && coords[1] === 39)
  )).toBe(true);
  const locationMarker = markers.find((marker) =>
    marker.setLngLat.mock.calls.some(([coords]) => coords[0] === 44.5336077 && coords[1] === 40.2054394)
  );
  fireEvent.click(locationMarker.element);
  expect(screen.getByText("Bug Testing Company")).toBeInTheDocument();
  expect(screen.queryByText("Downtown Delivery Route")).not.toBeInTheDocument();

  unmount();
  expect(removeRealtimeChannel).toHaveBeenCalledWith("channel");
});
