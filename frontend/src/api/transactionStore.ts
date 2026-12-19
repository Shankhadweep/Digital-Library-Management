import { Transaction, ListTransactionFilter, Book, Student } from '../types';
import { bookService } from './bookService';
import { transactionService } from './transactionService';
import { getActiveAuthToken } from './client';

const STORAGE_KEY = 'lib_transactions_history_v4';
const LEGACY_KEYS = [
  'lib_transactions_history',
  'lib_transactions_history_v2',
  'lib_transactions_history_v3',
];

type Listener = () => void;
const listeners = new Set<Listener>();
let inFlightSync: Promise<Transaction[]> | null = null;

const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.error('Error notifying transaction listener', e);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('transactions-updated'));
  }
};

export const sortTransactions = (items: Transaction[]): Transaction[] => {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime() || (a.id || 0);
    const timeB = new Date(b.createdAt || 0).getTime() || (b.id || 0);
    if (timeB !== timeA) return timeB - timeA;
    return (b.id || 0) - (a.id || 0);
  });
};

export const transactionStore = {
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  clearAll: () => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      notifyListeners();
    } catch {
      // Ignored
    }
  },

  getAll: (): Transaction[] => {
    if (!getActiveAuthToken()) return [];
    try {
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed: Transaction[] = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  record: (
    type: 'ISSUE' | 'RETURN',
    externalTxnId: string,
    student: Student | { id: number; name?: string },
    book: Book | { id: number; name?: string },
    fine: number = 0,
    customDateIssued?: string
  ): Transaction => {
    const all = transactionStore.getAll();
    const nowIso = new Date().toISOString();

    const newTxn: Transaction = {
      id: Date.now(),
      externalTxnId: externalTxnId || `txn-${Date.now()}`,
      transactionType: type,
      transactionStatus: 'SUCCESS',
      fine,
      createdAt: nowIso,
      updatedAt: nowIso,
      dateIssued: customDateIssued || (type === 'ISSUE' ? nowIso : undefined),
      student: {
        id: student.id,
        name: student.name || `Student #${student.id}`,
        department: (student as Student).department || 'COMPUTER_SCIENCE',
        rollNumber: (student as Student).rollNumber || `CS-${student.id}`,
        email: (student as Student).email || '',
      },
      book: {
        id: book.id,
        name: book.name || `Book #${book.id}`,
        genre: (book as Book).genre || 'SCIENCE',
        isAvailable: type === 'RETURN',
        issueCount: (book as Book).issueCount || 1,
        createdAt: (book as Book).createdAt || nowIso,
        updatedAt: nowIso,
        student: type === 'ISSUE' ? (student as Student) : null,
        author: (book as Book).author || { id: 1, name: 'Author', email: '' },
      },
    };

    const updated = [newTxn, ...all.filter((t) => t.externalTxnId !== newTxn.externalTxnId)];
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notifyListeners();
    return newTxn;
  },

  // Sync authoritative transaction history from backend (/transactions)
  syncWithBackend: async (): Promise<Transaction[]> => {
    if (!getActiveAuthToken()) return [];
    if (inFlightSync) return inFlightSync;

    const run = async (): Promise<Transaction[]> => {
      try {
        let serverTxns = await transactionService.getTransactions();
        if (
          serverTxns.length === 0 &&
          typeof window !== 'undefined' &&
          sessionStorage.getItem('lib_user_role') === 'ADMIN'
        ) {
          const allTxns = await transactionService.getAllTransactions();
          if (allTxns.length > 0) {
            serverTxns = allTxns;
          }
        }
        const local = transactionStore.getAll();
        const byKey = new Map<string, Transaction>();

        const keyOf = (t: Transaction) =>
          t.externalTxnId || (t.id ? `id-${t.id}` : `${t.transactionType}-${t.book?.id}-${t.student?.id}`);

        // Authoritative backend records first
        serverTxns.forEach((t) => {
          byKey.set(keyOf(t), t);
        });

        // Retain only very recent (< 15s) optimistic local transactions not yet returned by backend
        const now = Date.now();
        local.forEach((t) => {
          const k = keyOf(t);
          if (byKey.has(k) || k.startsWith('auto-issued-')) return;
          const ageMs = now - new Date(t.createdAt || 0).getTime();
          if (ageMs >= 0 && ageMs < 15_000) {
            byKey.set(k, t);
          }
        });

        const merged = sortTransactions(Array.from(byKey.values()));
        const prevJson = sessionStorage.getItem(STORAGE_KEY) || '[]';
        const nextJson = JSON.stringify(merged);
        if (prevJson !== nextJson) {
          sessionStorage.setItem(STORAGE_KEY, nextJson);
          notifyListeners();
        }
        return merged;
      } catch {
        return transactionStore.getAll();
      } finally {
        inFlightSync = null;
      }
    };

    inFlightSync = run();
    return inFlightSync;
  },

  // Query transactions with filter criteria
  query: async (filter?: ListTransactionFilter): Promise<Transaction[]> => {
    let list = await transactionStore.syncWithBackend();

    // Fallback: ensure any actively issued book without a persisted transaction row still shows up
    try {
      const liveBooks = await bookService.getAllBooks();
      const activeIssued = liveBooks.filter(
        (b) =>
          !b.isAvailable &&
          b.student &&
          (!filter?.studentId || b.student.id === filter.studentId)
      );
      const existingIssuePairs = new Set(
        list
          .filter((t) => t.transactionType === 'ISSUE' && t.book?.id && t.student?.id)
          .map((t) => `${t.book?.id}-${t.student?.id}`)
      );

      let newlyAdded = false;
      for (const b of activeIssued) {
        const pairKey = b.student ? `${b.id}-${b.student.id}` : '';
        if (b.student && !existingIssuePairs.has(pairKey)) {
          const autoTxn = transactionStore.record(
            'ISSUE',
            `auto-issued-${b.id}-${b.student.id}`,
            b.student,
            b
          );
          list = [autoTxn, ...list];
          newlyAdded = true;
        }
      }
      if (newlyAdded) {
        notifyListeners();
      }
    } catch {
      // Fallback to synced list
    }

    if (filter) {
      if (filter.transactionType) {
        list = list.filter((t) => t.transactionType === filter.transactionType);
      }
      if (filter.status) {
        list = list.filter((t) => t.transactionStatus === filter.status);
      }
      if (filter.studentId) {
        list = list.filter((t) => t.student?.id === filter.studentId);
      }
      if (filter.bookId) {
        list = list.filter((t) => t.book?.id === filter.bookId);
      }
    }

    return sortTransactions(list);
  },
};
