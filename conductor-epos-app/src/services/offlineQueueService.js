import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { createClientTransactionId } from '../utils/transactionId';
import offlineQueueStore from './offlineQueueStore';

export const QUEUE_OPERATION_TYPES = offlineQueueStore.QUEUE_OPERATION_TYPES;

const queueStore = offlineQueueStore.createOfflineQueueStore({
  openDatabaseAsync: (...args) => SQLite.openDatabaseAsync(...args),
  asyncStorage: AsyncStorage,
  createClientTransactionId,
});

export const getQueuedTransactions = () => queueStore.getQueuedTransactions();
export const enqueueTransaction = (operationType, payload) => queueStore.enqueueTransaction(operationType, payload);
export const removeQueuedTransaction = (localQueueId) => queueStore.removeQueuedTransaction(localQueueId);
export const recordQueueAttempt = (localQueueId) => queueStore.recordQueueAttempt(localQueueId);
export const getPendingTransactionCount = () => queueStore.getPendingTransactionCount();
