function positiveConfigValue(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const TELEMETRY_STALE_THRESHOLD_MS = positiveConfigValue(process.env.TELEMETRY_STALE_THRESHOLD_MS, 15_000);
const TELEMETRY_FRESHNESS_INTERVAL_MS = positiveConfigValue(process.env.TELEMETRY_FRESHNESS_INTERVAL_MS, 5_000);

module.exports = { TELEMETRY_STALE_THRESHOLD_MS, TELEMETRY_FRESHNESS_INTERVAL_MS };
