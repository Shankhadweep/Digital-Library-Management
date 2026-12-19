import { Book, Student } from '../types';
import { apiClient, API_BASE_URL, getActiveAuthToken } from './client';

export interface BorrowRequest {
  id: string;
  requestType: 'ISSUE' | 'RETURN';
  bookId: number;
  bookName: string;
  bookGenre?: string;
  bookAuthor?: string;
  studentId: number;
  studentName: string;
  studentRollNumber?: string;
  studentDepartment?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  requestedAt: string;
  resolvedAt?: string;
  note?: string;
  fine?: number;
}

export const APPROVAL_EXPIRY_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'lib_borrow_requests_v2';
const LEGACY_LOCAL_KEY = 'lib_borrow_requests_v1';

type Listener = () => void;
const listeners = new Set<Listener>();

// Monotonic sync generation & single-flight locks to prevent stale GET responses from resurrecting mutated requests
let syncGeneration = 0;
let inFlightSync: Promise<BorrowRequest[]> | null = null;
let activeMutationCount = 0;
const inFlightMutations = new Map<string, Partial<BorrowRequest>>();

export const getRemainingApprovalMs = (requestedAt: string, now = Date.now()): number => {
  const createdMs = new Date(requestedAt).getTime();
  if (Number.isNaN(createdMs)) return APPROVAL_EXPIRY_MS;
  return createdMs + APPROVAL_EXPIRY_MS - now;
};

export const isRequestExpired = (req: BorrowRequest, now = Date.now()): boolean => {
  if (req.status !== 'PENDING') return false;
  return getRemainingApprovalMs(req.requestedAt, now) <= 0;
};

export const formatRemainingApprovalTime = (requestedAt: string, now = Date.now()): string | null => {
  const remainingMs = getRemainingApprovalMs(requestedAt, now);
  if (remainingMs <= 0) return null;

  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
};

const readStorage = (): BorrowRequest[] => {
  if (typeof window === 'undefined') return [];
  try {
    localStorage.removeItem(LEGACY_LOCAL_KEY);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BorrowRequest[];
    return parsed.map((r) => ({
      ...r,
      requestType: r.requestType || 'ISSUE',
    }));
  } catch {
    return [];
  }
};

const writeStorage = (items: BorrowRequest[]) => {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.error('Error notifying borrow request listener', e);
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('borrow-requests-updated'));
  }
};

export const borrowRequestStore = {
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getAll: (): BorrowRequest[] => {
    if (!getActiveAuthToken()) return [];
    const now = Date.now();
    return readStorage().filter((r) => !isRequestExpired(r, now));
  },

  pruneExpired: (): boolean => {
    if (!getActiveAuthToken()) return false;
    const now = Date.now();
    const current = readStorage();
    const filtered = current.filter((r) => !isRequestExpired(r, now));
    if (filtered.length !== current.length) {
      writeStorage(filtered);
      notifyListeners();
      return true;
    }
    return false;
  },

  getPending: (): BorrowRequest[] => {
    return borrowRequestStore.getAll().filter((r) => r.status === 'PENDING');
  },

  getPendingBorrows: (): BorrowRequest[] => {
    return borrowRequestStore
      .getAll()
      .filter((r) => r.status === 'PENDING' && r.requestType === 'ISSUE');
  },

  getPendingReturns: (): BorrowRequest[] => {
    return borrowRequestStore
      .getAll()
      .filter((r) => r.status === 'PENDING' && r.requestType === 'RETURN');
  },

  getByStudentId: (studentId: number): BorrowRequest[] => {
    return borrowRequestStore.getAll().filter((r) => r.studentId === studentId);
  },

  getPendingForBookAndStudent: (bookId: number, studentId: number): BorrowRequest | undefined => {
    return borrowRequestStore
      .getAll()
      .find(
        (r) =>
          r.bookId === bookId &&
          r.studentId === studentId &&
          r.status === 'PENDING' &&
          r.requestType === 'ISSUE'
      );
  },

  getPendingReturnForBookAndStudent: (bookId: number, studentId: number): BorrowRequest | undefined => {
    return borrowRequestStore
      .getAll()
      .find(
        (r) =>
          r.bookId === bookId &&
          r.studentId === studentId &&
          r.status === 'PENDING' &&
          r.requestType === 'RETURN'
      );
  },

  getPendingForBookTitleAndStudent: (bookTitle: string, studentId: number): BorrowRequest | undefined => {
    const titleNorm = bookTitle.trim().toLowerCase();
    return borrowRequestStore
      .getAll()
      .find(
        (r) =>
          r.bookName.trim().toLowerCase() === titleNorm &&
          r.studentId === studentId &&
          r.status === 'PENDING' &&
          r.requestType === 'ISSUE'
      );
  },

  // Single-flight sync with generation guard so stale GET responses never revert in-flight mutations
  syncWithBackend: async (force = false): Promise<BorrowRequest[]> => {
    if (!getActiveAuthToken()) {
      return [];
    }
    if (!force && activeMutationCount > 0) {
      return borrowRequestStore.getAll();
    }
    if (inFlightSync && !force) {
      return inFlightSync;
    }

    const requestGeneration = ++syncGeneration;

    const runSync = async (): Promise<BorrowRequest[]> => {
      try {
        const response = await apiClient.get<any[]>('/borrow-requests');
        // Discard stale response if a mutation or newer sync started while this GET was in flight
        if (requestGeneration !== syncGeneration) {
          return borrowRequestStore.getAll();
        }

        if (Array.isArray(response.data)) {
          const now = Date.now();
          const serverRequests: BorrowRequest[] = response.data
            .map((item) => {
              const id = item.requestId || (item.id ? String(item.id) : `req-${Date.now()}`);
              const base: BorrowRequest = {
                id,
                requestType: (item.requestType || 'ISSUE').toUpperCase() as 'ISSUE' | 'RETURN',
                bookId: item.bookId || 0,
                bookName: item.bookName || '',
                bookGenre: item.bookGenre || '',
                bookAuthor: item.bookAuthor || 'Unknown',
                studentId: item.studentId || 0,
                studentName: item.studentName || `Student #${item.studentId}`,
                studentRollNumber: item.studentRollNumber || `CS-${item.studentId}`,
                studentDepartment: item.studentDepartment || 'General',
                status: (item.status || 'PENDING').toUpperCase() as BorrowRequest['status'],
                requestedAt: item.requestedAt ? new Date(item.requestedAt).toISOString() : new Date().toISOString(),
                resolvedAt: item.resolvedAt ? new Date(item.resolvedAt).toISOString() : undefined,
                note: item.note || '',
                fine: item.fine || 0,
              };
              const pendingPatch = inFlightMutations.get(id);
              return pendingPatch ? { ...base, ...pendingPatch } : base;
            })
            .filter((r) => !isRequestExpired(r, now));

          const local = readStorage();
          const mergedMap = new Map<string, BorrowRequest>();
          serverRequests.forEach((r) => mergedMap.set(r.id, r));
          local.forEach((r) => {
            const ageMs = now - new Date(r.requestedAt).getTime();
            if (!mergedMap.has(r.id) && ageMs >= 0 && ageMs < 15_000 && !isRequestExpired(r, now)) {
              mergedMap.set(r.id, r);
            }
          });

          const updated = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
          );

          const prevJson = sessionStorage.getItem(STORAGE_KEY) || '[]';
          const newJson = JSON.stringify(updated);
          if (prevJson !== newJson) {
            writeStorage(updated);
            notifyListeners();
          }
          return updated;
        }
      } catch {
        // Backend not reached or offline; fall back to local tab cache
      } finally {
        if (inFlightSync === currentPromise) {
          inFlightSync = null;
        }
      }
      return borrowRequestStore.getAll();
    };

    const currentPromise = runSync();
    inFlightSync = currentPromise;
    return currentPromise;
  },

  create: (
    book: Book,
    student: Student | { id: number; name?: string; rollNumber?: string; department?: string }
  ): BorrowRequest => {
    syncGeneration++;
    const all = borrowRequestStore.getAll();
    const newRequest: BorrowRequest = {
      id: `req-issue-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      requestType: 'ISSUE',
      bookId: book.id,
      bookName: book.name,
      bookGenre: book.genre,
      bookAuthor: book.author?.name || 'Unknown',
      studentId: student.id,
      studentName: student.name || `Student #${student.id}`,
      studentRollNumber: (student as Student).rollNumber || `CS-${student.id}`,
      studentDepartment: (student as Student).department || 'General',
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    };

    const updated = [newRequest, ...all];
    writeStorage(updated);
    notifyListeners();

    apiClient
      .post('/borrow-requests', {
        requestId: newRequest.id,
        requestType: 'ISSUE',
        bookId: newRequest.bookId,
        bookName: newRequest.bookName,
        bookGenre: newRequest.bookGenre,
        bookAuthor: newRequest.bookAuthor,
        studentId: newRequest.studentId,
        studentName: newRequest.studentName,
        studentRollNumber: newRequest.studentRollNumber,
        studentDepartment: newRequest.studentDepartment,
        status: 'PENDING',
      })
      .then(() => {
        borrowRequestStore.syncWithBackend(true);
      })
      .catch((err) => {
        console.warn('Backend server save failed for borrow request, stored locally', err);
      });

    return newRequest;
  },

  createReturn: (
    book: Book,
    student: Student | { id: number; name?: string; rollNumber?: string; department?: string },
    fine: number = 0
  ): BorrowRequest => {
    syncGeneration++;
    const all = borrowRequestStore.getAll();
    const newRequest: BorrowRequest = {
      id: `req-return-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      requestType: 'RETURN',
      bookId: book.id,
      bookName: book.name,
      bookGenre: book.genre,
      bookAuthor: book.author?.name || 'Unknown',
      studentId: student.id,
      studentName: student.name || `Student #${student.id}`,
      studentRollNumber: (student as Student).rollNumber || `CS-${student.id}`,
      studentDepartment: (student as Student).department || 'General',
      status: 'PENDING',
      fine,
      requestedAt: new Date().toISOString(),
    };

    const updated = [newRequest, ...all];
    writeStorage(updated);
    notifyListeners();

    apiClient
      .post('/borrow-requests', {
        requestId: newRequest.id,
        requestType: 'RETURN',
        bookId: newRequest.bookId,
        bookName: newRequest.bookName,
        bookGenre: newRequest.bookGenre,
        bookAuthor: newRequest.bookAuthor,
        studentId: newRequest.studentId,
        studentName: newRequest.studentName,
        studentRollNumber: newRequest.studentRollNumber,
        studentDepartment: newRequest.studentDepartment,
        status: 'PENDING',
        fine: newRequest.fine,
      })
      .then(() => {
        borrowRequestStore.syncWithBackend(true);
      })
      .catch((err) => {
        console.warn('Backend server save failed for return request, stored locally', err);
      });

    return newRequest;
  },

  approve: async (
    requestId: string,
    allocatedBookId?: number,
    note?: string,
    remainingFreeCopiesCount?: number
  ): Promise<BorrowRequest | null> => {
    const all = borrowRequestStore.getAll();
    const target = all.find((r) => r.id === requestId);
    if (!target) return null;

    syncGeneration++;
    activeMutationCount++;
    const resolvedAt = new Date().toISOString();
    const patch: Partial<BorrowRequest> = {
      status: 'APPROVED',
      resolvedAt,
      ...(allocatedBookId !== undefined ? { bookId: allocatedBookId } : {}),
      ...(note ? { note } : {}),
    };
    const mutatedIds = [requestId];
    inFlightMutations.set(requestId, patch);

    Object.assign(target, patch);

    if (target.requestType === 'ISSUE') {
      const approvedTitle = target.bookName?.trim().toLowerCase();
      all.forEach((other) => {
        if (other.id === target.id || other.status !== 'PENDING' || other.requestType !== 'ISSUE') {
          return;
        }
        const sameTitle = approvedTitle && other.bookName?.trim().toLowerCase() === approvedTitle;
        if (sameTitle && remainingFreeCopiesCount !== undefined && remainingFreeCopiesCount <= 0) {
          const otherPatch: Partial<BorrowRequest> = {
            status: 'REJECTED',
            resolvedAt,
            note: `Auto-rejected: All copies of "${target.bookName}" have been issued.`,
          };
          mutatedIds.push(other.id);
          inFlightMutations.set(other.id, otherPatch);
          Object.assign(other, otherPatch);
        }
      });
    }

    writeStorage(all);
    notifyListeners();

    try {
      await apiClient.post(`/borrow-requests/${encodeURIComponent(requestId)}/approve`);
    } finally {
      mutatedIds.forEach((id) => inFlightMutations.delete(id));
      activeMutationCount = Math.max(0, activeMutationCount - 1);
      await borrowRequestStore.syncWithBackend(true);
    }

    return target;
  },

  reject: async (requestId: string, note?: string): Promise<BorrowRequest | null> => {
    const all = borrowRequestStore.getAll();
    const target = all.find((r) => r.id === requestId);
    if (!target) return null;

    syncGeneration++;
    activeMutationCount++;
    const patch: Partial<BorrowRequest> = {
      status: 'REJECTED',
      resolvedAt: new Date().toISOString(),
      ...(note ? { note } : {}),
    };
    inFlightMutations.set(requestId, patch);

    Object.assign(target, patch);
    writeStorage(all);
    notifyListeners();

    try {
      await apiClient.post(`/borrow-requests/${encodeURIComponent(requestId)}/reject`, { note });
    } catch (err) {
      inFlightMutations.delete(requestId);
      activeMutationCount = Math.max(0, activeMutationCount - 1);
      await borrowRequestStore.syncWithBackend(true);
      throw err;
    }

    inFlightMutations.delete(requestId);
    activeMutationCount = Math.max(0, activeMutationCount - 1);
    await borrowRequestStore.syncWithBackend(true);

    return target;
  },

  cancel: (requestId: string): BorrowRequest | null => {
    const all = borrowRequestStore.getAll();
    const target = all.find((r) => r.id === requestId);
    if (!target) return null;

    syncGeneration++;
    activeMutationCount++;
    const patch: Partial<BorrowRequest> = {
      status: 'CANCELLED',
      resolvedAt: new Date().toISOString(),
    };
    inFlightMutations.set(requestId, patch);

    Object.assign(target, patch);
    writeStorage(all);
    notifyListeners();

    apiClient
      .post(`/borrow-requests/${encodeURIComponent(requestId)}/cancel`)
      .finally(() => {
        inFlightMutations.delete(requestId);
        activeMutationCount = Math.max(0, activeMutationCount - 1);
        borrowRequestStore.syncWithBackend(true);
      });

    return target;
  },

  // Clear all borrow requests in current tab session
  clearAll: () => {
    try {
      syncGeneration++;
      inFlightMutations.clear();
      sessionStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_LOCAL_KEY);
      notifyListeners();
    } catch {
      // Ignored
    }
  },
};

if (typeof window !== 'undefined') {
  // Real-time Server-Sent Events (SSE) push stream across devices/tabs via backend
  const initSseStream = () => {
    if (!('EventSource' in window)) return;
    try {
      const sse = new EventSource(`${API_BASE_URL}/borrow-requests/stream`);
      sse.addEventListener('REQUEST_UPDATE', () => {
        if (getActiveAuthToken() && activeMutationCount === 0) {
          borrowRequestStore.syncWithBackend();
        }
      });
      sse.onerror = () => {
        // EventSource automatically handles reconnection
      };
    } catch {
      // Fallback to polling
    }
  };
  initSseStream();

  // Single background polling loop (coalesced via single-flight; pauses during active mutations)
  setInterval(() => {
    if (!document.hidden && getActiveAuthToken() && activeMutationCount === 0) {
      borrowRequestStore.pruneExpired();
      borrowRequestStore.syncWithBackend();
    }
  }, 2500);

  // Sync immediately when the window gains focus or tab becomes visible
  window.addEventListener('focus', () => {
    if (getActiveAuthToken() && activeMutationCount === 0) {
      borrowRequestStore.syncWithBackend();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getActiveAuthToken() && activeMutationCount === 0) {
      borrowRequestStore.syncWithBackend();
    }
  });
}
