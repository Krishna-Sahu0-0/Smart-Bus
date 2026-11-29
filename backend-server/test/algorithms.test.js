const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const Stage = require('../models/Stage');
const Ticket = require('../models/Ticket');
const occupancyService = require('../services/occupancyService');
const trafficService = require('../services/trafficService');
const etaService = require('../services/etaService');

const originals = new Map();
const trafficBusId = 'TRAFFIC_TEST_BUS';

function replaceMethod(model, method, implementation) {
  if (!originals.has(model)) originals.set(model, {});
  const methods = originals.get(model);
  if (!Object.prototype.hasOwnProperty.call(methods, method)) methods[method] = model[method];
  model[method] = implementation;
}

function setOccupancyFixtures({ capacity = 50, passengerCounts = [] } = {}) {
  const bus = {
    busId: 'OCCUPANCY_TEST_BUS',
    routeId: 'ROUTE_TEST',
    currentStageId: 'STAGE_01',
    capacity,
    save: async () => {},
  };
  const tickets = passengerCounts.map((passengerCount) => ({
    fromSequence: 1,
    toSequence: 2,
    passengerCount,
  }));
  replaceMethod(Stage, 'findOne', () => ({
    lean: async () => ({ stageId: 'STAGE_01', sequence: 1 }),
  }));
  replaceMethod(Ticket, 'find', () => ({ lean: async () => tickets }));
  return bus;
}

afterEach(() => {
  for (const [model, methods] of originals) {
    for (const [method, implementation] of Object.entries(methods)) {
      model[method] = implementation;
    }
  }
  originals.clear();
  trafficService.resetTrafficState(trafficBusId);
});

test('occupancy classification preserves the established 0/39/40/50/51 boundaries', () => {
  const expected = [
    [0, 'MANY_SEATS_AVAILABLE'],
    [39, 'FEW_SEATS_AVAILABLE'],
    [40, 'NEAR_CAPACITY'],
    [50, 'NEAR_CAPACITY'],
    [51, 'OVER_CAPACITY'],
  ];

  for (const [occupancy, status] of expected) {
    assert.equal(occupancyService.classifySeats(occupancy, 50).occupancyStatus, status);
  }
});

test('available seats stop at zero without clamping occupancy to capacity', async () => {
  const bus = setOccupancyFixtures({ capacity: 50, passengerCounts: [51] });
  const result = await occupancyService.calculateOccupancy(bus);

  assert.equal(result.occupancy, 51);
  assert.equal(result.capacity, 50);
  assert.equal(result.availableSeats, 0);
  assert.equal(result.occupancyStatus, 'OVER_CAPACITY');
});

test('occupancy uses the registered capacity and recalculation preserves it', async () => {
  const bus = setOccupancyFixtures({ capacity: 40, passengerCounts: [39] });
  const result = await occupancyService.recalculateAndSave(bus);

  assert.equal(result.capacity, 40);
  assert.equal(result.availableSeats, 1);
  assert.equal(bus.capacity, 40);
});

test('invalid registered capacity uses the safe default', async () => {
  const bus = setOccupancyFixtures({ passengerCounts: [1] });
  bus.capacity = 0;
  const result = await occupancyService.calculateOccupancy(bus);

  assert.equal(result.capacity, 50);
  assert.equal(result.availableSeats, 49);
});

test('traffic delay begins only after more than five minutes below five km/h outside geofence', () => {
  const bus = { busId: trafficBusId, status: 'OPERATIONAL' };
  const start = new Date('2026-01-01T00:00:00.000Z');

  trafficService.processTraffic({ bus, speedKmh: 4, timestamp: start, insideGeofence: false });
  const atThreshold = trafficService.processTraffic({
    bus,
    speedKmh: 4,
    timestamp: new Date(start.getTime() + trafficService.TRAFFIC_DELAY_THRESHOLD_MS),
    insideGeofence: false,
  });
  assert.equal(atThreshold.status, 'OPERATIONAL');

  const beyondThreshold = trafficService.processTraffic({
    bus,
    speedKmh: 4,
    timestamp: new Date(start.getTime() + trafficService.TRAFFIC_DELAY_THRESHOLD_MS + 1),
    insideGeofence: false,
  });
  assert.equal(beyondThreshold.status, 'TRAFFIC_DELAY');
});

test('traffic timer resets inside a geofence and when speed returns to normal', () => {
  const bus = { busId: trafficBusId, status: 'OPERATIONAL' };
  const start = new Date('2026-01-01T00:00:00.000Z');
  const time = (milliseconds) => new Date(start.getTime() + milliseconds);

  trafficService.processTraffic({ bus, speedKmh: 2, timestamp: time(0), insideGeofence: false });
  const geofence = trafficService.processTraffic({
    bus,
    speedKmh: 2,
    timestamp: time(trafficService.TRAFFIC_DELAY_THRESHOLD_MS + 1),
    insideGeofence: true,
  });
  assert.equal(geofence.lowSpeedSince, null);
  assert.equal(geofence.status, 'OPERATIONAL');

  trafficService.processTraffic({ bus, speedKmh: 2, timestamp: time(400_000), insideGeofence: false });
  const normalSpeed = trafficService.processTraffic({
    bus,
    speedKmh: 5,
    timestamp: time(500_000),
    insideGeofence: false,
  });
  assert.equal(normalSpeed.lowSpeedSince, null);

  const restarted = trafficService.processTraffic({
    bus,
    speedKmh: 2,
    timestamp: time(trafficService.TRAFFIC_DELAY_THRESHOLD_MS + 401_000),
    insideGeofence: false,
  });
  assert.equal(restarted.status, 'OPERATIONAL');
});

test('Haversine distance matches a known equatorial distance', () => {
  const distance = etaService.haversineDistanceKm(0, 0, 0, 1);
  assert.ok(Math.abs(distance - 111.195) < 0.02);
  assert.equal(etaService.haversineDistanceKm(12.5, 76.8, 12.5, 76.8), 0);
});

test('ETA respects minimum near-stage and maximum travel-time boundaries', async () => {
  const stages = [
    { stageId: 'STAGE_01', stageName: 'Current', sequence: 1, latitude: 0, longitude: 0 },
    { stageId: 'STAGE_02', stageName: 'Target', sequence: 2, latitude: 0, longitude: 0.001 },
  ];
  replaceMethod(Stage, 'find', () => ({
    sort: () => ({ lean: async () => stages }),
  }));

  const nearStageEta = await etaService.calculateEta({
    busId: 'ETA_TEST_BUS',
    routeId: 'ROUTE_TEST',
    currentStageId: 'STAGE_01',
    currentLatitude: 0,
    currentLongitude: 0,
    currentSpeedKmh: 100,
    ewmaSpeedKmh: 100,
    status: 'OPERATIONAL',
  });
  assert.equal(nearStageEta.etaAvailable, true);
  assert.equal(nearStageEta.etaMinutes, 2);

  stages[1].longitude = 5;
  const maximumEta = await etaService.calculateEta({
    busId: 'ETA_TEST_BUS',
    routeId: 'ROUTE_TEST',
    currentStageId: 'STAGE_01',
    currentLatitude: 0,
    currentLongitude: 0,
    currentSpeedKmh: 1,
    ewmaSpeedKmh: 1,
    status: 'OPERATIONAL',
  });
  assert.equal(maximumEta.etaMinutes, etaService.MAX_ETA_MINUTES);
});
