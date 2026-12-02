const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, beforeEach, test } = require('node:test');
const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Stage = require('../models/Stage');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const createApiRouter = require('../routes/api');

const SECRET = 'unit-test-secret-that-is-long-enough-to-sign';
const originalEnv = {
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_ACCESS_TOKEN_EXPIRES_IN: process.env.JWT_ACCESS_TOKEN_EXPIRES_IN,
};
const originals = new Map();
const conductor = {
  _id: 'conductor-user-id',
  staffId: 'STAFF-001',
  name: 'Test Conductor',
  role: 'CONDUCTOR',
  active: true,
  pinHash: bcrypt.hashSync('1357', 4),
};
const depotAdmin = {
  _id: 'admin-user-id',
  staffId: 'STAFF-002',
  name: 'Test Depot Admin',
  role: 'DEPOT_ADMIN',
  active: true,
  pinHash: bcrypt.hashSync('2468', 4),
};

function replaceMethod(model, method, implementation) {
  if (!originals.has(model)) originals.set(model, {});
  const methods = originals.get(model);
  if (!Object.prototype.hasOwnProperty.call(methods, method)) methods[method] = model[method];
  model[method] = implementation;
}

function query(value) {
  return {
    select() { return this; },
    lean: async () => value,
  };
}

function signToken(user, expiresIn = '10m') {
  return jwt.sign({}, SECRET, {
    algorithm: 'HS256',
    subject: user._id,
    expiresIn,
  });
}

async function startApiServer() {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter({ emit() {} }));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

async function send(server, path, { method = 'GET', body, token } = {}) {
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  process.env.JWT_ACCESS_TOKEN_EXPIRES_IN = '15m';
});

afterEach(() => {
  for (const [model, methods] of originals) {
    for (const [method, implementation] of Object.entries(methods)) {
      model[method] = implementation;
    }
  }
  originals.clear();
  if (originalEnv.JWT_SECRET === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalEnv.JWT_SECRET;
  if (originalEnv.JWT_ACCESS_TOKEN_EXPIRES_IN === undefined) delete process.env.JWT_ACCESS_TOKEN_EXPIRES_IN;
  else process.env.JWT_ACCESS_TOKEN_EXPIRES_IN = originalEnv.JWT_ACCESS_TOKEN_EXPIRES_IN;
});

test('login returns a signed token and safe user details for valid credentials', async () => {
  replaceMethod(User, 'findOne', () => query(conductor));
  const server = await startApiServer();
  try {
    const result = await send(server, '/auth/login', {
      method: 'POST',
      body: { staffId: conductor.staffId, pin: '1357' },
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);
    assert.deepEqual(result.body.user, {
      staffId: conductor.staffId,
      name: conductor.name,
      role: conductor.role,
    });
    assert.equal(Object.hasOwn(result.body, 'pin'), false);
    assert.equal(JSON.stringify(result.body).includes(conductor.pinHash), false);
    assert.equal(jwt.verify(result.body.token, SECRET, { algorithms: ['HS256'] }).sub, conductor._id);
  } finally {
    await closeServer(server);
  }
});

test('wrong PIN and unknown staff ID receive the same generic login response', async () => {
  replaceMethod(User, 'findOne', ({ staffId }) => query(staffId === conductor.staffId ? conductor : null));
  const server = await startApiServer();
  try {
    const wrongPin = await send(server, '/auth/login', {
      method: 'POST',
      body: { staffId: conductor.staffId, pin: '0000' },
    });
    const unknownStaff = await send(server, '/auth/login', {
      method: 'POST',
      body: { staffId: 'UNKNOWN', pin: '1357' },
    });

    assert.equal(wrongPin.status, 401);
    assert.equal(unknownStaff.status, 401);
    assert.equal(wrongPin.body.message, unknownStaff.body.message);
  } finally {
    await closeServer(server);
  }
});

test('inactive users cannot log in', async () => {
  replaceMethod(User, 'findOne', () => query({ ...conductor, active: false }));
  const server = await startApiServer();
  try {
    const result = await send(server, '/auth/login', {
      method: 'POST',
      body: { staffId: conductor.staffId, pin: '1357' },
    });
    assert.equal(result.status, 401);
    assert.equal(result.body.message, 'Invalid staff ID or PIN.');
  } finally {
    await closeServer(server);
  }
});

test('protected ticket endpoint rejects missing, invalid, and expired tokens', async () => {
  const server = await startApiServer();
  try {
    const missing = await send(server, '/tickets', { method: 'POST', body: {} });
    const invalid = await send(server, '/tickets', { method: 'POST', body: {}, token: 'not-a-token' });
    const expired = await send(server, '/tickets', { method: 'POST', body: {}, token: signToken(conductor, '-1s') });

    assert.equal(missing.status, 401);
    assert.equal(invalid.status, 401);
    assert.equal(expired.status, 401);
    assert.match(expired.body.message, /expired/i);
  } finally {
    await closeServer(server);
  }
});

test('valid conductor token can create a ticket without changing public bus reads', async () => {
  const bus = {
    busId: 'BUS-001',
    routeId: 'ROUTE-001',
    currentStageId: 'STAGE-01',
    capacity: 40,
    async save() {},
  };
  const stages = [
    { stageId: 'STAGE-01', routeId: 'ROUTE-001', sequence: 1, active: true },
    { stageId: 'STAGE-02', routeId: 'ROUTE-001', sequence: 2, active: true },
  ];
  const tickets = [];
  replaceMethod(User, 'findById', () => query(conductor));
  replaceMethod(Bus, 'find', () => ({ lean: async () => [{ busId: bus.busId }] }));
  replaceMethod(Bus, 'findOne', async () => bus);
  replaceMethod(Route, 'findOne', async () => ({ routeId: bus.routeId }));
  replaceMethod(Stage, 'find', () => ({ lean: async () => stages }));
  replaceMethod(Stage, 'findOne', () => query(stages[0]));
  replaceMethod(Ticket, 'findOne', async () => null);
  replaceMethod(Ticket, 'create', async (ticket) => {
    tickets.push(ticket);
    return ticket;
  });
  replaceMethod(Ticket, 'find', () => ({ lean: async () => tickets }));

  const server = await startApiServer();
  try {
    const publicBuses = await send(server, '/buses');
    const ticket = await send(server, '/tickets', {
      method: 'POST',
      token: signToken(conductor),
      body: {
        clientTransactionId: 'AUTH-TXN-001',
        busId: bus.busId,
        routeId: bus.routeId,
        ticketType: 'CASH',
        fromStage: 'STAGE-01',
        toStage: 'STAGE-02',
        passengerCount: 1,
      },
    });

    assert.equal(publicBuses.status, 200);
    assert.equal(publicBuses.body.buses[0].busId, bus.busId);
    assert.equal(ticket.status, 201);
    assert.equal(ticket.body.ticket.clientTransactionId, 'AUTH-TXN-001');
  } finally {
    await closeServer(server);
  }
});

test('depot admin role cannot perform conductor-only ticket actions', async () => {
  replaceMethod(User, 'findById', () => query(depotAdmin));
  const server = await startApiServer();
  try {
    const result = await send(server, '/tickets', {
      method: 'POST',
      token: signToken(depotAdmin),
      body: { staffId: conductor.staffId, role: 'CONDUCTOR' },
    });
    assert.equal(result.status, 403);
  } finally {
    await closeServer(server);
  }
});
