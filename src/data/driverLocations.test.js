import { buildMapDrivers, getDriverCoordinates } from "./driverLocations";

const defaultDriver = { fullName: "Default", activeContractName: "Default campaign" };
const location = { driver_email: "az@gmail.com", latitude: 40.2054394, longitude: 44.5336077 };

test("shows the database driver's coordinates and does not invent coordinates for empty values", () => {
  expect(buildMapDrivers([], [], [location], {}, {}, defaultDriver)).toEqual([
    expect.objectContaining({ id: "location-az@gmail.com", coords: [44.5336077, 40.2054394] }),
  ]);
  expect(getDriverCoordinates(null, null)).toBeNull();
  expect(getDriverCoordinates("", " ")).toBeNull();
  expect(getDriverCoordinates(undefined, 40)).toBeNull();
  expect(getDriverCoordinates(181, 40)).toBeNull();
  expect(getDriverCoordinates(44, 91)).toBeNull();
  expect(getDriverCoordinates("0", "0")).toEqual([0, 0]);
});

test("uses valid latest coordinates, keeps signed drivers and does not duplicate matched drivers", () => {
  const drivers = [
    { id: 1, email: " AZ@gmail.com ", name: "Az", contractid: 3, lan: 42, lat: 39 },
    { id: 2, email: "other@example.com", contractid: 3 },
  ];
  const signed = [{ contract_id: 3, driver_email: "signed@example.com" }];
  const locations = [
    { driver_email: "az@gmail.com", latitude: null, longitude: null },
    { ...location, driver_email: "AZ@GMAIL.COM", latitude: "40.2054394", longitude: "44.5336077" },
    { ...location, latitude: 41, longitude: 45 },
    { driver_email: "signed@example.com", latitude: 40, longitude: 44 },
  ];
  expect(buildMapDrivers(drivers, signed, locations, { 3: "Campaign" }, {}, defaultDriver)).toEqual([
    expect.objectContaining({ id: 1, fullName: "Az", activeContractName: "Campaign", coords: [44.5336077, 40.2054394] }),
    expect.objectContaining({ id: "location-signed@example.com", activeContractName: "Campaign", coords: [44, 40] }),
  ]);
});

test("shows the signed driver's real campaign and prefers an active campaign when there are several", () => {
  const signed = [
    { contract_id: "8", driver_email: "az@gmail.com", status: "completed" },
    { contract_id: 3, driver_email: " AZ@GMAIL.COM ", status: "active" },
    { contract_id: 4, driver_email: "other@example.com", status: "active" },
  ];
  const names = { 3: "Bug Testing Company", 4: "Another campaign", 8: "Old campaign" };
  expect(buildMapDrivers([], signed, [location], names, {}, defaultDriver)).toEqual([
    expect.objectContaining({ id: "location-az@gmail.com", activeContractName: "Bug Testing Company" }),
  ]);
  expect(buildMapDrivers([{ id: 1, email: "az@gmail.com" }], signed, [location], names, {}, defaultDriver)).toEqual([
    expect.objectContaining({ id: 1, activeContractName: "Bug Testing Company" }),
  ]);
});

test("falls back to the driver's coordinates only when there is no valid location", () => {
  const drivers = [{ id: 1, email: "az@gmail.com", contractid: 3, lan: "43", lat: "39" }];
  expect(buildMapDrivers(drivers, [], [], {}, {}, defaultDriver)[0].coords).toEqual([43, 39]);
  expect(buildMapDrivers(drivers, [], [location], {}, {}, defaultDriver)[0].coords).toEqual([44.5336077, 40.2054394]);
});
