const assert = require('node:assert/strict');
const { test } = require('node:test');
const Bus = require('../models/Bus');
const createController = require('../controllers/eposController');
const {
  TELEMETRY_STALE_THRESHOLD_MS,
  TELEMETRY_FRESHNESS_INTERVAL_MS,
  evaluateTelemetryFreshness,
  markTelemetryFresh,
  emitTelemetryRecovery,
  startTelemetryFreshnessEvaluator,
  stopTelemetryFreshnessEvaluator,
} = require('../services/telemetryFreshnessService');

function createBusModel(buses) {
  return {
    find(filter) {
      return {
        lean: async () => buses.filter((bus) => bus.telemetryFreshness === filter.telemetryFreshness
          && bus.lastTelemetryAt < filter.lastTelemetryAt.$lt),
      };
    },
    async updateOne(filter, update) {
      const bus = buses.find((candidate) => candidate.busId === filter.busId
        && candidate.telemetryFreshness === filter.telemetryFreshness
        && candidate.lastTelemetryAt < filter.lastTelemetryAt.$lt);
      if (!bus) return { modifiedCount: 0 };
      Object.assign(bus, update.$set);
      return { modifiedCount: 1 };
    },
  };
}

test('freshness evaluator preserves NEVER_SEEN and FRESH through the exact 15-second boundary', async () => {
  const now = new Date('2026-12-03T12:00:00.000Z');
  const buses = [
    { busId: 'NEVER', routeId: 'R1', telemetryFreshness: 'NEVER_SEEN', status: 'OPERATIONAL' },
    { busId: 'RECENT', routeId: 'R1', telemetryFreshness: 'FRESH', lastTelemetryAt: new Date(now.getTime() - TELEMETRY_STALE_THRESHOLD_MS + 1), status: 'TRAFFIC_DELAY' },
    { busId: 'BOUNDARY', routeId: 'R1', telemetryFreshness: 'FRESH', lastTelemetryAt: new Date(now.getTime() - TELEMETRY_STALE_THRESHOLD_MS), status: 'VEHICLE_DISABLED' },
    { busId: 'OLD', routeId: 'R1', telemetryFreshness: 'FRESH', lastTelemetryAt: new Date(now.getTime() - TELEMETRY_STALE_THRESHOLD_MS - 1), status: 'TRAFFIC_DELAY' },
  ];
  const events = [];
  const staleCount = await evaluateTelemetryFreshness({
    io: { emit: (event, payload) => events.push({ event, payload }) },
    now,
    busModel: createBusModel(buses),
  });

  assert.equal(TELEMETRY_FRESHNESS_INTERVAL_MS, 5_000);
  assert.equal(staleCount, 1);
  assert.equal(buses[0].telemetryFreshness, 'NEVER_SEEN');
  assert.equal(buses[1].telemetryFreshness, 'FRESH');
  assert.equal(buses[2].telemetryFreshness, 'FRESH');
  assert.equal(buses[3].telemetryFreshness, 'STALE');
  assert.equal(buses[1].status, 'TRAFFIC_DELAY');
  assert.equal(buses[2].status, 'VEHICLE_DISABLED');
  assert.equal(buses[3].status, 'TRAFFIC_DELAY');
  assert.deepEqual(events, [{
    event: 'TELEMETRY_STALE',
    payload: {
      busId: 'OLD',
      routeId: 'R1',
      lastTelemetryAt: buses[3].lastTelemetryAt,
      telemetryAgeMs: TELEMETRY_STALE_THRESHOLD_MS + 1,
      telemetryFreshness: 'STALE',
    },
  }]);
});

test('repeated evaluator runs emit one stale event per transition', async () => {
  const now = new Date('2026-12-03T12:00:00.000Z');
  const buses = [{
    busId: 'BUS-1',
    routeId: 'R1',
    telemetryFreshness: 'FRESH',
    lastTelemetryAt: new Date(now.getTime() - TELEMETRY_STALE_THRESHOLD_MS - 1),
  }];
  const events = [];
  const options = { io: { emit: (event, payload) => events.push({ event, payload }) }, now, busModel: createBusModel(buses) };

  assert.equal(await evaluateTelemetryFreshness(options), 1);
  assert.equal(await evaluateTelemetryFreshness(options), 0);
  assert.equal(events.length, 1);
});

test('fresh telemetry restores freshness and emits recovery without changing bus operational status', () => {
  const serverReceivedAt = new Date('2026-12-03T12:00:01.000Z');
  const buses = [
    { busId: 'TRAFFIC', routeId: 'R1', telemetryFreshness: 'STALE', status: 'TRAFFIC_DELAY' },
    { busId: 'DISABLED', routeId: 'R1', telemetryFreshness: 'STALE', status: 'VEHICLE_DISABLED' },
    { busId: 'NEW', routeId: 'R1', telemetryFreshness: 'NEVER_SEEN', status: 'OPERATIONAL' },
  ];
  const events = [];
  const io = { emit: (event, payload) => events.push({ event, payload }) };

  for (const bus of buses) {
    const freshness = markTelemetryFresh(bus, serverReceivedAt);
    emitTelemetryRecovery(io, freshness);
    assert.equal(bus.telemetryFreshness, 'FRESH');
    assert.equal(bus.lastTelemetryAt, serverReceivedAt);
  }

  assert.deepEqual(buses.map((bus) => bus.status), ['TRAFFIC_DELAY', 'VEHICLE_DISABLED', 'OPERATIONAL']);
  assert.deepEqual(events.map(({ event }) => event), ['TELEMETRY_RECOVERED', 'TELEMETRY_RECOVERED']);
  assert.equal(events[0].payload.serverReceivedAt, serverReceivedAt);
  assert.equal(events[0].payload.telemetryFreshness, 'FRESH');
});

test('bus list and detail reads expose freshness, including legacy buses without a stored state', async () => {
  const originalFind = Bus.find;
  const originalFindOne = Bus.findOne;
  const controller = createController({ emit() {} });
  const recent = { busId: 'RECENT', routeId: 'R1', lastTelemetryAt: new Date() };
  const neverSeen = { busId: 'NEVER', routeId: 'R1' };
  Bus.find = () => ({ lean: async () => [recent, neverSeen] });
  Bus.findOne = () => ({ lean: async () => recent });
  const response = { json(body) { this.body = body; return body; } };

  try {
    await controller.listBuses({}, response);
    assert.equal(response.body.buses[0].telemetryFreshness, 'FRESH');
    assert.equal(response.body.buses[1].telemetryFreshness, 'NEVER_SEEN');
    await controller.getBus({ params: { busId: 'RECENT' } }, response);
    assert.equal(response.body.bus.telemetryFreshness, 'FRESH');
  } finally {
    Bus.find = originalFind;
    Bus.findOne = originalFindOne;
  }
});

test('freshness evaluator interval starts once and is cleared on shutdown', async () => {
  let intervalCount = 0;
  let clearedInterval = null;
  const fakeBusModel = {
    async updateMany() {},
    find() { return { lean: async () => [] }; },
  };
  const io = { emit() {} };
  const timer = { id: 1 };
  const setIntervalFn = () => { intervalCount += 1; return timer; };
  const clearIntervalFn = (value) => { clearedInterval = value; };

  startTelemetryFreshnessEvaluator(io, { busModel: fakeBusModel, setIntervalFn, clearIntervalFn });
  startTelemetryFreshnessEvaluator(io, { busModel: fakeBusModel, setIntervalFn, clearIntervalFn });
  assert.equal(intervalCount, 1);
  stopTelemetryFreshnessEvaluator();
  await new Promise(setImmediate);
  assert.equal(clearedInterval, timer);
});
