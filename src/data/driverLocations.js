export const normalizeDriverEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export function getDriverCoordinates(longitude, latitude) {
  if ((typeof longitude !== "string" && typeof longitude !== "number") ||
      (typeof latitude !== "string" && typeof latitude !== "number") ||
      (typeof longitude === "string" && !longitude.trim()) ||
      (typeof latitude === "string" && !latitude.trim())) return null;

  const lng = Number(longitude);
  const lat = Number(latitude);
  return Number.isFinite(lng) && Number.isFinite(lat) &&
    lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90 ? [lng, lat] : null;
}

export function buildMapDrivers(driverRows, signedContractRows, locationRows, campaignNameById, vehicleMediaByEmail, defaultDriver) {
  const signedEmailsByContract = {};
  const campaignNameByEmail = {};
  const activeCampaignByEmail = new Set();
  (signedContractRows || []).forEach((row) => {
    const contractId = String(row?.contract_id ?? "");
    const email = normalizeDriverEmail(row?.driver_email);
    if (!contractId || !email) return;
    if (!signedEmailsByContract[contractId]) signedEmailsByContract[contractId] = [];
    if (!signedEmailsByContract[contractId].includes(email)) signedEmailsByContract[contractId].push(email);
    const campaignName = campaignNameById[contractId];
    if (!campaignName || (campaignNameByEmail[email] && activeCampaignByEmail.has(email))) return;
    if (campaignNameByEmail[email] && String(row?.status || "").toLowerCase() !== "active") return;
    campaignNameByEmail[email] = campaignName;
    if (String(row?.status || "").toLowerCase() === "active") activeCampaignByEmail.add(email);
  });

  const latestLocationByEmail = {};
  (locationRows || []).forEach((row) => {
    const email = normalizeDriverEmail(row?.driver_email);
    if (!email || latestLocationByEmail[email]) return;
    const coords = getDriverCoordinates(row?.longitude, row?.latitude);
    if (coords) latestLocationByEmail[email] = coords;
  });

  const driversByEmail = new Set();
  const drivers = (driverRows || []).map((driver) => {
    const contractKey = String(driver?.contractid ?? "");
    const email = normalizeDriverEmail(driver?.email) || signedEmailsByContract[contractKey]?.[0] || "";
    if (email) driversByEmail.add(email);
    const coords = latestLocationByEmail[email] || getDriverCoordinates(driver?.lan, driver?.lat);
    if (!coords) return null;
    const media = vehicleMediaByEmail[email] || {};
    return {
      id: driver.id,
      fullName: driver?.name || defaultDriver.fullName,
      activeContractName: campaignNameById[driver.contractid] || campaignNameByEmail[email] || defaultDriver.activeContractName,
      coords,
      carPhotoLeft: media.left || defaultDriver.carPhotoLeft,
      carPhotoRight: media.right || defaultDriver.carPhotoRight,
    };
  }).filter(Boolean);

  const locationDrivers = Object.entries(latestLocationByEmail)
    .filter(([email]) => !driversByEmail.has(email))
    .map(([email, coords]) => {
      const media = vehicleMediaByEmail[email] || {};
      return {
        id: `location-${email}`,
        fullName: email,
        activeContractName: campaignNameByEmail[email] || defaultDriver.activeContractName,
        coords,
        carPhotoLeft: media.left || defaultDriver.carPhotoLeft,
        carPhotoRight: media.right || defaultDriver.carPhotoRight,
      };
    });

  return [...drivers, ...locationDrivers];
}
