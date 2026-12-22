const DEFAULT_LEAD_TIME_DAYS = 7;

const startOfDay = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
};

const addDays = (date, days) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

const isValidDate = (date) => date instanceof Date && !Number.isNaN(date.getTime());

const parseDate = (value) => {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      ? date : null;
  }
  const date = new Date(value);
  return isValidDate(date) ? date : null;
};

const getDuration = (duration) => {
  const match = String(duration ?? "").match(/^(\d+)([mdwh])?$/i);
  if (!match) return null;
  return { value: Number(match[1]), unit: (match[2] || "m").toLowerCase() };
};

const addDuration = (startDate, duration) => {
  const parsed = getDuration(duration);
  if (!parsed) return null;

  const endDate = new Date(startDate);
  if (parsed.unit === "m") {
    const day = endDate.getDate();
    endDate.setDate(1);
    endDate.setMonth(endDate.getMonth() + parsed.value);
    const lastDay = new Date(endDate.getFullYear(), endDate.getMonth() + 1, 0).getDate();
    endDate.setDate(Math.min(day, lastDay));
  } else if (parsed.unit === "w") endDate.setDate(endDate.getDate() + parsed.value * 7);
  else if (parsed.unit === "d") endDate.setDate(endDate.getDate() + parsed.value);
  else endDate.setHours(endDate.getHours() + parsed.value);

  return isValidDate(endDate) ? endDate : null;
};

export const getOriginalCampaignStartDate = (campaign) => {
  const configuredStart = parseDate(campaign?.original_start_at);
  if (configuredStart) return startOfDay(configuredStart);

  const postedAt = parseDate(campaign?.created_at);
  return postedAt ? addDays(startOfDay(postedAt), DEFAULT_LEAD_TIME_DAYS) : null;
};

export const getVehicleCampaignStartDate = (vehicle) => {
  const wrappedAt = parseDate(vehicle?.wraped_at);
  return wrappedAt ? startOfDay(wrappedAt) : null;
};

export const getVehicleCampaignDates = (campaign, vehicle) => {
  const start = getVehicleCampaignStartDate(vehicle);
  return { start, end: start ? addDuration(start, campaign?.duration) : null };
};

export const getFleetDriverContractState = (driver, contract, vehicle, now = new Date()) => {
  const hasContract = driver?.contractid !== null && driver?.contractid !== undefined && driver?.contractid !== "";
  if (!hasContract) return { hasContract: false, completed: false, canChange: true };

  const { end } = getVehicleCampaignDates(contract, vehicle);
  const completed = Boolean(end && now >= end);
  return { hasContract, completed, canChange: completed };
};

export const getCampaignDateRange = (campaign) => {
  const dates = (campaign?.vehicles || [])
    .map((vehicle) => getVehicleCampaignDates(campaign, vehicle))
    .filter(({ start }) => start);

  if (!dates.length) return { start: null, end: null };

  return {
    start: new Date(Math.min(...dates.map(({ start }) => start.getTime()))),
    end: dates.some(({ end }) => !end) ? null : new Date(Math.max(...dates.map(({ end }) => end.getTime()))),
  };
};

export const getEffectiveCampaignStartDate = (campaign) => getCampaignDateRange(campaign).start;

export const getCampaignEndDate = (campaign) => getCampaignDateRange(campaign).end;

// Progress % strictly bounded between 0-100, measured against fixed effective start/finish dates.
export const getCampaignProgressPercent = (campaign, now = new Date()) => {
  const { start: startDate, end: endDate } = getCampaignDateRange(campaign);
  if (!startDate || !endDate) return 0;

  const total = endDate.getTime() - startDate.getTime();
  if (total <= 0) return 100;

  const elapsed = now.getTime() - startDate.getTime();
  if (elapsed <= 0) return 0;
  if (elapsed >= total) return 100;

  return Math.min(100, Math.max(0, Math.floor((elapsed / total) * 100)));
};

// Whole days remaining until the fixed finish date, floored at 0.
export const getCampaignDaysRemaining = (campaign, now = new Date()) => {
  const endDate = getCampaignEndDate(campaign);
  if (!endDate) return 0;

  const remainingMs = endDate.getTime() - now.getTime();
  return Math.max(Math.ceil(remainingMs / 86400000), 0);
};