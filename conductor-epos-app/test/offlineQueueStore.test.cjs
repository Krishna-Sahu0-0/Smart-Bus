const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  DATABASE_NAME,
  QUEUE_KEY,
  QUEUE_OPERATION_TYPES,
  SCHEMA_SQL,
  createOfflineQueueStore,
} = require('../src/services/offlineQueueStore');

class FakeDatabase {
  constructor() {
    this.schema = '';
    this.rows = new Map();
    this.nextRowId = 1;
    this.failWrites = 0;
  }

  async execAsync(sql) {
    this.schema += sql;
  }

  async withTransactionAsync(task) {
    const rows = new Map(this.rows);
    const nextRowId = this.nextRowId;
    try {
      await task();
    } catch (error) {
      this.rows = rows;
      this.nextRowId = nextRowId;
      throw error;
    }
  }

  async runAsync(sql, ...params) {
    if (this.failWrites) {
      this.failWrites -= 1;
      throw new Error('Mock SQLite write failure');
    }
    const values = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
    if (sql.includes('INSERT') && sql.includes('INTO offline_transactions')) {
      const [localQueueId, operationType, payload, createdAt, attempts, status] = values;
      if (this.rows.has(localQueueId)) {
        if (sql.includes('INSERT OR IGNORE')) return { changes: 0 };
        throw new Error('Duplicate localQueueId');
      }
      this.rows.set(localQueueId, {
        localQueueId,
        operationType,
        payload,
        createdAt,
        attempts,
        status,
        rowid: this.nextRowId++,
      });
      return { changes: 1 };
    }
    if (sql.includes('DELETE FROM offline_transactions')) {
      return { changes: this.rows.delete(values[0]) ? 1 : 0 };
    }
    if (sql.includes('UPDATE offline_transactions')) {
      const row = this.rows.get(values[0]);
      if (!row) return { changes: 0 };
      row.attempts += 1;
      row.status = 'PENDING';
      return { changes: 1 };
    }
    throw new Error(`Unexpected SQL write: ${sql}`);
  }

  async getFirstAsync(sql, ...params) {
    if (sql.includes('COUNT(*)')) {
      const [status] = params;
      return { count: [...this.rows.values()].filter((row) => row.status === status).length };
    }
    const [localQueueId] = params;
    const row = this.rows.get(localQueueId);
    if (!row) return null;
    const { rowid, ...selected } = row;
    return selected;
  }

  async getAllAsync(sql, ...params) {
    const [status] = params;
    return [...this.rows.values()]
      .filter((row) => row.status === status)
      .sort((left, right) => left.rowid - right.rowid)
      .map(({ rowid, ...row }) => row);
  }
}

class MemoryStorage {
  constructor(initialValue = null) {
    this.values = new Map(initialValue === null ? [] : [[QUEUE_KEY, initialValue]]);
    this.removeCalls = 0;
    this.failRemoveCalls = 0;
  }

  async getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  async removeItem(key) {
    this.removeCalls += 1;
    if (this.failRemoveCalls) {
      this.failRemoveCalls -= 1;
      throw new Error('Mock AsyncStorage removal failure');
    }
    this.values.delete(key);
  }
}

function createHarness({ legacyQueue, gateDatabaseOpen = false, createdAtValues } = {}) {
  const database = new FakeDatabase();
  const asyncStorage = new MemoryStorage(legacyQueue === undefined ? null : JSON.stringify(legacyQueue));
  let openCalls = 0;
  let queueId = 0;
  let transactionId = 0;
  let releaseOpen;
  const openGate = new Promise((resolve) => { releaseOpen = resolve; });
  const store = createOfflineQueueStore({
    asyncStorage,
    openDatabaseAsync: async (name) => {
      assert.equal(name, DATABASE_NAME);
      openCalls += 1;
      if (gateDatabaseOpen) await openGate;
      return database;
    },
    createClientTransactionId: () => `GENERATED-${++transactionId}`,
    createQueueId: () => `LOCAL-${++queueId}`,
    now: (() => {
      let second = 0;
      return () => createdAtValues
        ? new Date(createdAtValues[second++])
        : new Date(Date.UTC(2026, 0, 1, 0, 0, second++));
    })(),
  });
  return {
    store,
    database,
    asyncStorage,
    getOpenCalls: () => openCalls,
    releaseOpen,
  };
}

function legacyItem(localQueueId, operationType, clientTransactionId, createdAt) {
  return {
    localQueueId,
    operationType,
    payload: { clientTransactionId, busId: 'BUS-1', marker: localQueueId },
    createdAt,
    attempts: 2,
    status: 'PENDING',
  };
}

test('initializes the SQLite schema and handles each supported operation in FIFO order', async () => {
  const harness = createHarness();
  const operations = Object.values(QUEUE_OPERATION_TYPES);
  const inserted = [];

  for (const [index, operationType] of operations.entries()) {
    inserted.push(await harness.store.enqueueTransaction(operationType, {
      clientTransactionId: `TX-${index}`,
      busId: 'BUS-1',
    }));
  }

  assert.match(harness.database.schema, /CREATE TABLE IF NOT EXISTS offline_transactions/);
  assert.match(harness.database.schema, /localQueueId TEXT PRIMARY KEY NOT NULL/);
  assert.match(harness.database.schema, /CREATE INDEX IF NOT EXISTS idx_offline_transactions_status_created/);
  assert.deepEqual((await harness.store.getQueuedTransactions()).map((item) => item.localQueueId), inserted.map((item) => item.localQueueId));
  assert.equal(await harness.store.getPendingTransactionCount(), operations.length);
  assert.equal(harness.getOpenCalls(), 1);
});

test('returns transactions in insertion order when createdAt values are reversed', async () => {
  const harness = createHarness({
    createdAtValues: [
      '2026-01-03T00:00:00.000Z',
      '2026-01-02T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    ],
  });
  const inserted = [];

  for (const transactionId of ['TX-1', 'TX-2', 'TX-3']) {
    inserted.push(await harness.store.enqueueTransaction(QUEUE_OPERATION_TYPES.TICKET, {
      clientTransactionId: transactionId,
    }));
  }

  const queued = await harness.store.getQueuedTransactions();
  assert.deepEqual(queued.map((item) => item.localQueueId), inserted.map((item) => item.localQueueId));
  assert.deepEqual(queued.map((item) => item.createdAt), [
    '2026-01-03T00:00:00.000Z',
    '2026-01-02T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z',
  ]);
});

test('removal and retry attempts preserve the client transaction ID and pending count', async () => {
  const { store } = createHarness();
  const item = await store.enqueueTransaction(QUEUE_OPERATION_TYPES.TICKET, {
    clientTransactionId: 'TX-STABLE',
    busId: 'BUS-1',
  });

  await store.recordQueueAttempt(item.localQueueId);
  const [retried] = await store.getQueuedTransactions();
  assert.equal(retried.attempts, 1);
  assert.equal(retried.payload.clientTransactionId, 'TX-STABLE');
  assert.equal(await store.getPendingTransactionCount(), 1);

  await store.removeQueuedTransaction(item.localQueueId);
  assert.deepEqual(await store.getQueuedTransactions(), []);
  assert.equal(await store.getPendingTransactionCount(), 0);
});

test('migrates the AsyncStorage queue once without changing queue or transaction IDs', async () => {
  const legacyQueue = [
    legacyItem('OLD-2', QUEUE_OPERATION_TYPES.QUICK_COUNT, 'TX-2', '2026-01-01T00:00:02.000Z'),
    legacyItem('OLD-1', QUEUE_OPERATION_TYPES.TICKET, 'TX-1', '2026-01-01T00:00:01.000Z'),
    legacyItem('OLD-3', QUEUE_OPERATION_TYPES.PASS_SCAN, 'TX-3', '2026-01-01T00:00:03.000Z'),
  ];
  const harness = createHarness({ legacyQueue });

  const queued = await harness.store.getQueuedTransactions();
  assert.deepEqual(queued.map((item) => item.localQueueId), ['OLD-2', 'OLD-1', 'OLD-3']);
  assert.deepEqual(queued.map((item) => item.payload.clientTransactionId), ['TX-2', 'TX-1', 'TX-3']);
  assert.equal(harness.asyncStorage.values.has(QUEUE_KEY), false);
  assert.equal(harness.asyncStorage.removeCalls, 1);
  assert.equal(await harness.store.getPendingTransactionCount(), 3);
  assert.equal(harness.asyncStorage.removeCalls, 1);
});

test('retries an interrupted migration without duplicating persisted transactions', async () => {
  const legacyQueue = [legacyItem('OLD-1', QUEUE_OPERATION_TYPES.TICKET, 'TX-1', '2026-01-01T00:00:01.000Z')];
  const harness = createHarness({ legacyQueue });
  harness.asyncStorage.failRemoveCalls = 1;

  await assert.rejects(harness.store.getQueuedTransactions(), /Mock AsyncStorage removal failure/);
  assert.equal(harness.asyncStorage.values.has(QUEUE_KEY), true);
  assert.equal(harness.database.rows.size, 1);

  const queued = await harness.store.getQueuedTransactions();
  assert.equal(queued.length, 1);
  assert.equal(queued[0].localQueueId, 'OLD-1');
  assert.equal(harness.database.rows.size, 1);
  assert.equal(harness.asyncStorage.values.has(QUEUE_KEY), false);
});

test('migration database failure retains the original AsyncStorage queue', async () => {
  const legacyQueue = [legacyItem('OLD-1', QUEUE_OPERATION_TYPES.TICKET, 'TX-1', '2026-01-01T00:00:01.000Z')];
  const harness = createHarness({ legacyQueue });
  const originalValue = harness.asyncStorage.values.get(QUEUE_KEY);
  harness.database.failWrites = 1;

  await assert.rejects(harness.store.getQueuedTransactions(), /Mock SQLite write failure/);
  assert.equal(harness.asyncStorage.values.get(QUEUE_KEY), originalValue);
  assert.equal(harness.asyncStorage.removeCalls, 0);
  assert.equal(harness.database.rows.size, 0);
});

test('invalid legacy records are reported and retained while valid records persist', async () => {
  const legacyQueue = [
    legacyItem('OLD-1', QUEUE_OPERATION_TYPES.TICKET, 'TX-1', '2026-01-01T00:00:01.000Z'),
    { ...legacyItem('BAD-1', 'UNSUPPORTED', 'TX-BAD', '2026-01-01T00:00:02.000Z') },
  ];
  const harness = createHarness({ legacyQueue });

  await assert.rejects(harness.store.getQueuedTransactions(), /invalid records and was retained/);
  assert.equal(harness.asyncStorage.values.has(QUEUE_KEY), true);
  assert.equal(harness.database.rows.size, 1);
  assert.equal(harness.asyncStorage.removeCalls, 0);
});

test('malformed SQLite payloads fail reads without deleting queued rows', async () => {
  const harness = createHarness();
  const item = await harness.store.enqueueTransaction(QUEUE_OPERATION_TYPES.PASS_SCAN, {
    clientTransactionId: 'TX-1',
  });
  const row = harness.database.rows.get(item.localQueueId);
  row.payload = '{invalid';

  await assert.rejects(harness.store.getQueuedTransactions(), /malformed payload JSON/);
  assert.equal(harness.database.rows.has(item.localQueueId), true);
  assert.equal(await harness.store.getPendingTransactionCount(), 1);
});

test('concurrent initialization and queue access share one database setup', async () => {
  const harness = createHarness({ gateDatabaseOpen: true });
  const readPromise = harness.store.getQueuedTransactions();
  const countPromise = harness.store.getPendingTransactionCount();
  const enqueuePromise = harness.store.enqueueTransaction(QUEUE_OPERATION_TYPES.QUICK_COUNT, {
    clientTransactionId: 'TX-1',
  });

  await new Promise(setImmediate);
  assert.equal(harness.getOpenCalls(), 1);
  harness.releaseOpen();

  const [queued, count, enqueued] = await Promise.all([readPromise, countPromise, enqueuePromise]);
  assert.deepEqual(queued, []);
  assert.equal(count, 0);
  assert.equal(enqueued.payload.clientTransactionId, 'TX-1');
  assert.equal(harness.getOpenCalls(), 1);
  assert.equal(await harness.store.getPendingTransactionCount(), 1);
});
