const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Stage = require('../models/Stage');
const Ticket = require('../models/Ticket');
const Pass = require('../models/Pass');
const createController = require('../controllers/eposController');

const originals = new Map();

function replaceMethod(model, method, implementation) {
  if (!originals.has(model)) originals.set(model, {});
  const methods = originals.get(model);
  if (!Object.prototype.hasOwnProperty.call(methods, method)) methods[method] = model[method];
  model[method] = implementation;
}

function setupController() {
  const tickets = [];
  const stages = [
    { stageId: 'STAGE_01', routeId: 'ROUTE_01', sequence: 1, active: true },
    { stageId: 'STAGE_02', routeId: 'ROUTE_01', sequence: 2, active: true },
  ];
  let busSaves = 0;
  const bus = {
    busId: 'BUS_01',
    routeId: 'ROUTE_01',
    currentStageId: 'STAGE_01',
    capacity: 50,
    save: async () => { busSaves += 1; },
  };
  const pass = {
    passId: 'PASS_01',
    active: true,
    validFrom: new Date(Date.now() - 60_000),
    validUntil: new Date(Date.now() + 60_000),
    permittedStages: ['STAGE_01', 'STAGE_02'],
    passType: 'STUDENT',
  };

  replaceMethod(Bus, 'findOne', async ({ busId }) => (busId === bus.busId ? bus : null));
  replaceMethod(Route, 'findOne', async ({ routeId }) => (routeId === bus.routeId ? { routeId } : null));
  replaceMethod(Stage, 'find', () => ({ lean: async () => stages }));
  replaceMethod(Stage, 'findOne', ({ stageId }) => ({
    lean: async () => stages.find((stage) => stage.stageId === stageId) || null,
  }));
  replaceMethod(Ticket, 'find', ({ busId, status }) => ({
    lean: async () => tickets.filter((ticket) => ticket.busId === busId && ticket.status === status),
  }));
  replaceMethod(Ticket, 'findOne', async ({ clientTransactionId }) => (
    tickets.find((ticket) => ticket.clientTransactionId === clientTransactionId) || null
  ));
  replaceMethod(Ticket, 'create', async (data) => {
    if (data.clientTransactionId && tickets.some((ticket) => ticket.clientTransactionId === data.clientTransactionId)) {
      const duplicateError = new Error('Duplicate client transaction ID');
      duplicateError.code = 11000;
      duplicateError.keyPattern = { clientTransactionId: 1 };
      throw duplicateError;
    }
    const ticket = { ...data };
    tickets.push(ticket);
    return ticket;
  });
  replaceMethod(Pass, 'findOne', async ({ passId }) => (passId === pass.passId ? pass : null));

  return {
    controller: createController({ emit: () => {} }),
    tickets,
    getBusSaves: () => busSaves,
  };
}

function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

afterEach(() => {
  for (const [model, methods] of originals) {
    for (const [method, implementation] of Object.entries(methods)) {
      model[method] = implementation;
    }
  }
  originals.clear();
});

test('retries for ticket, QR scan, and quick count return one original ticket', async () => {
  const { controller, tickets, getBusSaves } = setupController();
  const transactions = [
    {
      handle: controller.createTicket,
      body: {
        clientTransactionId: 'TXN-TICKET',
        busId: 'BUS_01',
        routeId: 'ROUTE_01',
        ticketType: 'CASH',
        fromStage: 'STAGE_01',
        toStage: 'STAGE_02',
        passengerCount: 2,
      },
    },
    {
      handle: controller.scanPass,
      body: {
        clientTransactionId: 'TXN-SCAN',
        passId: 'PASS_01',
        busId: 'BUS_01',
        routeId: 'ROUTE_01',
        fromStage: 'STAGE_01',
        toStage: 'STAGE_02',
      },
    },
    {
      handle: controller.quickCount,
      body: {
        clientTransactionId: 'TXN-QUICK',
        busId: 'BUS_01',
        routeId: 'ROUTE_01',
        fromStage: 'STAGE_01',
        toStage: 'STAGE_02',
        passengerCount: 3,
      },
    },
  ];

  for (const transaction of transactions) {
    const first = response();
    const retry = response();
    await transaction.handle({ body: transaction.body }, first);
    await transaction.handle({ body: transaction.body }, retry);
    assert.equal(first.statusCode, 201);
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.body.ticket.ticketId, first.body.ticket.ticketId);
  }

  assert.equal(tickets.length, 3);
  assert.equal(getBusSaves(), 3);

  const independentScan = { ...transactions[1].body, clientTransactionId: 'TXN-SCAN-NEW' };
  await controller.scanPass({ body: independentScan }, response());
  assert.equal(tickets.length, 4);
});

test('duplicate-key race returns the winner and recalculates occupancy only once', async () => {
  const { controller, tickets, getBusSaves } = setupController();
  let releaseCreates;
  const createBarrier = new Promise((resolve) => { releaseCreates = resolve; });
  let createCalls = 0;
  replaceMethod(Ticket, 'create', async (data) => {
    createCalls += 1;
    if (createCalls === 2) releaseCreates();
    await createBarrier;
    if (tickets.some((ticket) => ticket.clientTransactionId === data.clientTransactionId)) {
      const duplicateError = new Error('Duplicate client transaction ID');
      duplicateError.code = 11000;
      throw duplicateError;
    }
    const ticket = { ...data };
    tickets.push(ticket);
    return ticket;
  });

  const body = {
    clientTransactionId: 'TXN-RACE',
    busId: 'BUS_01',
    routeId: 'ROUTE_01',
    ticketType: 'CASH',
    fromStage: 'STAGE_01',
    toStage: 'STAGE_02',
    passengerCount: 4,
  };
  const first = response();
  const second = response();
  await Promise.all([
    controller.createTicket({ body }, first),
    controller.createTicket({ body }, second),
  ]);

  assert.equal(tickets.length, 1);
  assert.equal(first.body.ticket.ticketId, second.body.ticket.ticketId);
  assert.equal(first.body.occupancy.occupancy, 4);
  assert.equal(second.body.occupancy.occupancy, 4);
  assert.equal(getBusSaves(), 1);
});
