import { Transaction, ListTransactionFilter, Book, Student } from '../types';
import { bookService } from './bookService';

const STORAGE_KEY = 'lib_transactions_history_v4';
const LEGACY_KEYS = [
  'lib_transactions_history',
  'lib_transactions_history_v2',
  'lib_transactions_history_v3',
];

type Listener = () => void;
const listeners = new Set<Listener>();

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

// Clean start: all historical transactions removed from database and store
const SEED_TRANSACTIONS: Transaction[] = [];

// Single sort: Reverse order as executed by admin (latest action done by admin at the top)
export const sortTransactions = (items: Transaction[]): Transaction[] => {
  return [...items].sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime() || (a.id || 0);
    const timeB = new Date(b.createdAt || 0).getTime() || (b.id || 0);
    return timeB - timeA;
  });
};

export const transactionStore = {
  // Subscribe to real-time transaction updates
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  // Clear all transactions completely from current tab store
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

  // Get all recorded transactions from current tab session storage
  getAll: (): Transaction[] => {
    try {
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));

      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_TRANSACTIONS));
        return [];
      }
      const parsed: Transaction[] = JSON.parse(raw);
      return parsed;
    } catch {
      return [];
    }
  },

  // Record a new issue or return transaction and notify all listeners immediately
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

  // Query transactions with filter criteria
  query: async (filter?: ListTransactionFilter): Promise<Transaction[]> => {
    let list = transactionStore.getAll();

    // Also sync with active issued books in case any external changes occurred
    try {
      const liveBooks = await bookService.getAllBooks();
      const activeIssued = liveBooks.filter(
        (b) =>
          !b.isAvailable &&
          b.student &&
          (!filter?.studentId || b.student.id === filter.studentId)
      );
      const existingBookIds = new Set(
        list
          .filter((t) => t.transactionType === 'ISSUE' && t.book)
          .map((t) => t.book?.id)
      );

      let newlyAdded = false;
      for (const b of activeIssued) {
        if (!existingBookIds.has(b.id) && b.student) {
          const autoTxn = transactionStore.record(
            'ISSUE',
            `auto-issued-${b.id}-${b.student.id}`,
            b.student,
            b
          );
          list.push(autoTxn);
          newlyAdded = true;
        }
      }
      if (newlyAdded) {
        notifyListeners();
      }
    } catch {
      // Fallback to cached list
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

    // Sort in reverse order: latest action by admin at the top
    return sortTransactions(list);
  },
};
