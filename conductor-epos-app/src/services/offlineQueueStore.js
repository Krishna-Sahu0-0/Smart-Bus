const DATABASE_NAME = 'conductor-offline-queue.db';
const QUEUE_KEY = '@smartbus/offline-transaction-queue';

const QUEUE_OPERATION_TYPES = {
  TICKET: 'CREATE_TICKET',
  QUICK_COUNT: 'QUICK_PASS_COUNT',
  PASS_SCAN: 'SCAN_PASS',
};

const SUPPORTED_OPERATIONS = new Set(Object.values(QUEUE_OPERATION_TYPES));

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS offline_transactions (
  localQueueId TEXT PRIMARY KEY NOT NULL,
  operationType TEXT NOT NULL,
  payload TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING'
);
CREATE INDEX IF NOT EXISTS idx_offline_transactions_status_created
  ON offline_transactions (status, createdAt);
`;

const INSERT_SQL = `
INSERT OR IGNORE INTO offline_transactions
  (localQueueId, operationType, payload, createdAt, attempts, status)
VALUES (?, ?, ?, ?, ?, ?)
`;

function createQueueId() {
  return `QUEUE-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function validateQueueItem(item, indexLabel = 'transaction') {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new Error(`${indexLabel} must be an object`);
  }
  if (typeof item.localQueueId !== 'string' || !item.localQueueId.trim()) {
    throw new Error(`${indexLabel} is missing a valid localQueueId`);
  }
  if (!SUPPORTED_OPERATIONS.has(item.operationType)) {
    throw new Error(`${indexLabel} has an unsupported operationType`);
  }
  if (!item.payload || typeof item.payload !== 'object' || Array.isArray(item.payload)) {
    throw new Error(`${indexLabel} has an invalid payload`);
  }
  if (typeof item.payload.clientTransactionId !== 'string' || !item.payload.clientTransactionId.trim()) {
    throw new Error(`${indexLabel} is missing a valid clientTransactionId`);
  }
  if (typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt))) {
    throw new Error(`${indexLabel} has an invalid createdAt`);
  }
  if (!Number.isInteger(item.attempts) || item.attempts < 0) {
    throw new Error(`${indexLabel} has an invalid attempts count`);
  }
  if (item.status !== 'PENDING') {
    throw new Error(`${indexLabel} has an invalid queue status`);
  }
  return item;
}

function isSamePersistedItem(row, item, payloadJson) {
  return row
    && row.localQueueId === item.localQueueId
    && row.operationType === item.operationType
    && row.payload === payloadJson
    && row.createdAt === item.createdAt
    && row.attempts === item.attempts
    && row.status === item.status;
}

function createOfflineQueueStore({
  openDatabaseAsync,
  asyncStorage,
  createClientTransactionId,
  createQueueId: makeQueueId = createQueueId,
  now = () => new Date(),
}) {
  let initializationPromise = null;

  async function migrateLegacyQueue(database) {
    const savedQueue = await asyncStorage.getItem(QUEUE_KEY);
    if (savedQueue === null) return;

    let legacyQueue;
    try {
      legacyQueue = JSON.parse(savedQueue);
    } catch (error) {
      throw new Error(`Legacy offline queue is malformed and was retained: ${error.message}`);
    }
    if (!Array.isArray(legacyQueue)) {
      throw new Error('Legacy offline queue must be an array and was retained.');
    }

    const validItems = [];
    const invalidItems = [];
    legacyQueue.forEach((item, index) => {
      try {
        validateQueueItem(item, `Legacy transaction at index ${index}`);
        validItems.push(item);
      } catch (error) {
        invalidItems.push(error.message);
      }
    });

    if (validItems.length) {
      await database.withTransactionAsync(async () => {
        for (const item of validItems) {
          const payloadJson = JSON.stringify(item.payload);
          await database.runAsync(
            INSERT_SQL,
            item.localQueueId,
            item.operationType,
            payloadJson,
            item.createdAt,
            item.attempts,
            item.status,
          );
          const persisted = await database.getFirstAsync(
            'SELECT localQueueId, operationType, payload, createdAt, attempts, status FROM offline_transactions WHERE localQueueId = ?',
            item.localQueueId,
          );
          if (!isSamePersistedItem(persisted, item, payloadJson)) {
            throw new Error(`SQLite could not confirm legacy transaction ${item.localQueueId}`);
          }
        }
      });
    }

    if (invalidItems.length) {
      throw new Error(`Legacy offline queue contains invalid records and was retained: ${invalidItems.join('; ')}`);
    }

    await asyncStorage.removeItem(QUEUE_KEY);
  }

  function ensureInitialized() {
    if (!initializationPromise) {
      initializationPromise = (async () => {
        const database = await openDatabaseAsync(DATABASE_NAME);
        await database.execAsync(SCHEMA_SQL);
        await migrateLegacyQueue(database);
        return database;
      })().catch((error) => {
        initializationPromise = null;
        throw error;
      });
    }
    return initializationPromise;
  }

  async function getQueuedTransactions() {
    const database = await ensureInitialized();
    const rows = await database.getAllAsync(
      `SELECT localQueueId, operationType, payload, createdAt, attempts, status
       FROM offline_transactions
       WHERE status = ?
       ORDER BY createdAt ASC, rowid ASC`,
      'PENDING',
    );
    return rows.map((row) => {
      let payload;
      try {
        payload = JSON.parse(row.payload);
      } catch (error) {
        throw new Error(`Queued transaction ${row.localQueueId} has malformed payload JSON: ${error.message}`);
      }
      const item = { ...row, payload };
      try {
        return validateQueueItem(item, `Queued transaction ${row.localQueueId}`);
      } catch (error) {
        throw new Error(`Queued transaction ${row.localQueueId} is invalid: ${error.message}`);
      }
    });
  }

  async function enqueueTransaction(operationType, payload) {
    if (!SUPPORTED_OPERATIONS.has(operationType)) throw new Error(`Unsupported queued operation: ${operationType}`);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Queued transaction payload must be an object.');
    }

    const clientTransactionId = payload.clientTransactionId || createClientTransactionId();
    if (typeof clientTransactionId !== 'string' || !clientTransactionId.trim()) {
      throw new Error('clientTransactionId must be a non-empty string.');
    }
    const queuedPayload = { ...payload, clientTransactionId };
    const payloadJson = JSON.stringify(queuedPayload);
    if (typeof payloadJson !== 'string') throw new Error('Queued transaction payload could not be serialized.');

    const item = {
      localQueueId: makeQueueId(),
      operationType,
      payload: queuedPayload,
      createdAt: now().toISOString(),
      attempts: 0,
      status: 'PENDING',
    };
    const database = await ensureInitialized();
    await database.runAsync(
      `INSERT INTO offline_transactions
        (localQueueId, operationType, payload, createdAt, attempts, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      item.localQueueId,
      item.operationType,
      payloadJson,
      item.createdAt,
      item.attempts,
      item.status,
    );
    return item;
  }

  async function removeQueuedTransaction(localQueueId) {
    const database = await ensureInitialized();
    await database.runAsync(
      'DELETE FROM offline_transactions WHERE localQueueId = ?',
      localQueueId,
    );
  }

  async function recordQueueAttempt(localQueueId) {
    const database = await ensureInitialized();
    await database.runAsync(
      "UPDATE offline_transactions SET attempts = attempts + 1, status = 'PENDING' WHERE localQueueId = ?",
      localQueueId,
    );
  }

  async function getPendingTransactionCount() {
    const database = await ensureInitialized();
    const result = await database.getFirstAsync(
      'SELECT COUNT(*) AS count FROM offline_transactions WHERE status = ?',
      'PENDING',
    );
    return result.count;
  }

  return {
    getQueuedTransactions,
    enqueueTransaction,
    removeQueuedTransaction,
    recordQueueAttempt,
    getPendingTransactionCount,
  };
}

module.exports = {
  DATABASE_NAME,
  QUEUE_KEY,
  QUEUE_OPERATION_TYPES,
  SCHEMA_SQL,
  createOfflineQueueStore,
};
