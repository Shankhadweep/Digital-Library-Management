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
    // Clean up legacy shared localStorage key to prevent cross-tab Student/Admin leakage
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

  // Sync with backend server (strictly skipped for unauthenticated guests)
  syncWithBackend: async (): Promise<BorrowRequest[]> => {
    if (!getActiveAuthToken()) {
      return [];
    }
    try {
      const response = await apiClient.get<any[]>('/borrow-requests');
      if (Array.isArray(response.data)) {
        const now = Date.now();
        const serverRequests: BorrowRequest[] = response.data
          .map((item) => ({
            id: item.requestId || (item.id ? String(item.id) : `req-${Date.now()}`),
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
          }))
          .filter((r) => !isRequestExpired(r, now));

        // Keep only very recent local in-flight requests (< 15s) not yet returned by server;
        // expired or server-deleted requests are never resurrected.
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
    }
    return borrowRequestStore.getAll();
  },

  create: (
    book: Book,
    student: Student | { id: number; name?: string; rollNumber?: string; department?: string }
  ): BorrowRequest => {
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
        borrowRequestStore.syncWithBackend();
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
        borrowRequestStore.syncWithBackend();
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

    target.status = 'APPROVED';
    target.resolvedAt = new Date().toISOString();
    if (allocatedBookId !== undefined) {
      target.bookId = allocatedBookId;
    }
    if (note) {
      target.note = note;
    }

    if (target.requestType === 'ISSUE') {
      const approvedTitle = target.bookName?.trim().toLowerCase();
      const nowIso = new Date().toISOString();

      all.forEach((other) => {
        if (other.id === target.id || other.status !== 'PENDING' || other.requestType !== 'ISSUE') {
          return;
        }
        const sameTitle = approvedTitle && other.bookName?.trim().toLowerCase() === approvedTitle;
        if (sameTitle && remainingFreeCopiesCount !== undefined && remainingFreeCopiesCount <= 0) {
          other.status = 'REJECTED';
          other.resolvedAt = nowIso;
          other.note = `Auto-rejected: All copies of "${target.bookName}" have been issued.`;
        }
      });
    }

    writeStorage(all);
    notifyListeners();

    try {
      await apiClient.post(`/borrow-requests/${encodeURIComponent(requestId)}/approve`);
    } catch (err) {
      console.warn('Backend server approve notice:', err);
    }
    await borrowRequestStore.syncWithBackend();

    return target;
  },

  reject: async (requestId: string, note?: string): Promise<BorrowRequest | null> => {
    const all = borrowRequestStore.getAll();
    const target = all.find((r) => r.id === requestId);
    if (!target) return null;

    target.status = 'REJECTED';
    target.resolvedAt = new Date().toISOString();
    if (note) target.note = note;
    writeStorage(all);
    notifyListeners();

    try {
      await apiClient.post(`/borrow-requests/${encodeURIComponent(requestId)}/reject`, { note });
    } catch (err) {
      console.warn('Backend server reject notice:', err);
    }
    await borrowRequestStore.syncWithBackend();

    return target;
  },

  cancel: (requestId: string): BorrowRequest | null => {
    const all = borrowRequestStore.getAll();
    const target = all.find((r) => r.id === requestId);
    if (!target) return null;

    target.status = 'CANCELLED';
    target.resolvedAt = new Date().toISOString();
    writeStorage(all);
    notifyListeners();

    apiClient
      .post(`/borrow-requests/${encodeURIComponent(requestId)}/cancel`)
      .then(() => {
        borrowRequestStore.syncWithBackend();
      })
      .catch(() => {});

    return target;
  },

  // Clear all borrow requests in current tab session
  clearAll: () => {
    try {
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
        if (getActiveAuthToken()) {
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

  // Rapid background auto-sync polling (only when authenticated)
  setInterval(() => {
    if (!document.hidden && getActiveAuthToken()) {
      borrowRequestStore.pruneExpired();
      borrowRequestStore.syncWithBackend();
    }
  }, 1500);

  // Sync immediately when the window gains focus or tab becomes visible
  window.addEventListener('focus', () => {
    if (getActiveAuthToken()) {
      borrowRequestStore.syncWithBackend();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getActiveAuthToken()) {
      borrowRequestStore.syncWithBackend();
    }
  });
}
