const Bus = require('../models/Bus');
const { TELEMETRY_STALE_THRESHOLD_MS, TELEMETRY_FRESHNESS_INTERVAL_MS } = require('../config/telemetryFreshness');

async function evaluateTelemetryFreshness({ io, now = new Date(), busModel = Bus }) {
  const staleBefore = new Date(now.getTime() - TELEMETRY_STALE_THRESHOLD_MS);
  const buses = await busModel.find({
    telemetryFreshness: 'FRESH',
    lastTelemetryAt: { $lt: staleBefore },
  }).lean();
  let staleCount = 0;

  for (const bus of buses) {
    const result = await busModel.updateOne({
      busId: bus.busId,
      telemetryFreshness: 'FRESH',
      lastTelemetryAt: { $lt: staleBefore },
    }, {
      $set: { telemetryFreshness: 'STALE' },
    });

    if (result.modifiedCount !== 1) continue;
    staleCount += 1;
    const lastTelemetryAt = new Date(bus.lastTelemetryAt);
    io.emit('TELEMETRY_STALE', {
      busId: bus.busId,
      routeId: bus.routeId,
      lastTelemetryAt,
      telemetryAgeMs: now.getTime() - lastTelemetryAt.getTime(),
      telemetryFreshness: 'STALE',
    });
  }

  return staleCount;
}

function getTelemetryFreshness(bus, now = new Date()) {
  if (['NEVER_SEEN', 'FRESH', 'STALE'].includes(bus.telemetryFreshness)) return bus.telemetryFreshness;
  if (!bus.lastTelemetryAt) return 'NEVER_SEEN';
  return now.getTime() - new Date(bus.lastTelemetryAt).getTime() > TELEMETRY_STALE_THRESHOLD_MS
    ? 'STALE'
    : 'FRESH';
}

function markTelemetryFresh(bus, serverReceivedAt) {
  const recovered = bus.telemetryFreshness === 'STALE';
  bus.telemetryFreshness = 'FRESH';
  bus.lastTelemetryAt = serverReceivedAt;
  return {
    recovered,
    payload: {
      busId: bus.busId,
      routeId: bus.routeId,
      lastTelemetryAt: serverReceivedAt,
      serverReceivedAt,
      telemetryAgeMs: 0,
      telemetryFreshness: 'FRESH',
    },
  };
}

function emitTelemetryRecovery(io, freshness) {
  if (freshness.recovered) io.emit('TELEMETRY_RECOVERED', freshness.payload);
}

let evaluatorInterval = null;
let clearEvaluatorInterval = clearInterval;
let evaluatorRunning = false;
let legacyStatesInitialized = false;
let evaluatorGeneration = 0;

function startTelemetryFreshnessEvaluator(io, {
  busModel = Bus,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
} = {}) {
  if (evaluatorInterval) return;
  clearEvaluatorInterval = clearIntervalFn;
  const generation = ++evaluatorGeneration;

  const evaluate = async () => {
    if (evaluatorRunning || generation !== evaluatorGeneration) return;
    evaluatorRunning = true;
    try {
      if (!legacyStatesInitialized) {
        await busModel.updateMany({
          lastTelemetryAt: { $type: 'date' },
          telemetryFreshness: { $exists: false },
        }, {
          $set: { telemetryFreshness: 'FRESH' },
        });
        if (generation !== evaluatorGeneration) return;
        legacyStatesInitialized = true;
      }
      if (generation === evaluatorGeneration) await evaluateTelemetryFreshness({ io, busModel });
    } catch (error) {
      console.error(`Telemetry freshness evaluation failed: ${error.message}`);
    } finally {
      evaluatorRunning = false;
    }
  };

  evaluatorInterval = setIntervalFn(evaluate, TELEMETRY_FRESHNESS_INTERVAL_MS);
  void evaluate();
}

function stopTelemetryFreshnessEvaluator() {
  if (!evaluatorInterval) return;
  evaluatorGeneration += 1;
  clearEvaluatorInterval(evaluatorInterval);
  evaluatorInterval = null;
  legacyStatesInitialized = false;
}

module.exports = {
  TELEMETRY_STALE_THRESHOLD_MS,
  TELEMETRY_FRESHNESS_INTERVAL_MS,
  evaluateTelemetryFreshness,
  getTelemetryFreshness,
  markTelemetryFresh,
  emitTelemetryRecovery,
  startTelemetryFreshnessEvaluator,
  stopTelemetryFreshnessEvaluator,
};
