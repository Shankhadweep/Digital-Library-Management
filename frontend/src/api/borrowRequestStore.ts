import { Book, Student } from '../types';
import { apiClient, API_BASE_URL } from './client';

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

const STORAGE_KEY = 'lib_borrow_requests_v1';
const SYNC_CHANNEL_NAME = 'lib_borrow_requests_sync_v1';

type Listener = () => void;
const listeners = new Set<Listener>();

// Cross-tab broadcast channel
const broadcastChannel =
  typeof window !== 'undefined' && 'BroadcastChannel' in window
    ? new BroadcastChannel(SYNC_CHANNEL_NAME)
    : null;

const notifyListeners = (broadcast = true) => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (e) {
      console.error('Error notifying borrow request listener', e);
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('borrow-requests-updated'));
    if (broadcast && broadcastChannel) {
      try {
        broadcastChannel.postMessage({ type: 'UPDATED', timestamp: Date.now() });
      } catch {
        // BroadcastChannel fallback
      }
    }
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
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as BorrowRequest[];
      return parsed.map((r) => ({
        ...r,
        requestType: r.requestType || 'ISSUE',
      }));
    } catch {
      return [];
    }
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

  // Sync with backend server
  syncWithBackend: async (): Promise<BorrowRequest[]> => {
    try {
      const response = await apiClient.get<any[]>('/borrow-requests');
      if (Array.isArray(response.data)) {
        const serverRequests: BorrowRequest[] = response.data.map((item) => ({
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
        }));

        // Merge server requests with local storage
        const local = borrowRequestStore.getAll();
        const mergedMap = new Map<string, BorrowRequest>();

        // Server is authoritative
        serverRequests.forEach((r) => mergedMap.set(r.id, r));

        // Keep local requests that might still be in-flight
        local.forEach((r) => {
          if (!mergedMap.has(r.id)) {
            mergedMap.set(r.id, r);
          }
        });

        const updated = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        );

        const prevJson = localStorage.getItem(STORAGE_KEY) || '[]';
        const newJson = JSON.stringify(updated);
        if (prevJson !== newJson) {
          localStorage.setItem(STORAGE_KEY, newJson);
          notifyListeners(true);
        }
        return updated;
      }
    } catch {
      // Backend not reached or offline; fall back to local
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notifyListeners();

    // Persist to backend server asynchronously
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    notifyListeners();

    // Persist to backend server asynchronously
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

    // Auto-reject competing pending requests for this book in local store ONLY if no more free copies remain
    if (target.requestType === 'ISSUE') {
      const approvedTitle = target.bookName?.trim().toLowerCase();
      const nowIso = new Date().toISOString();

      all.forEach((other) => {
        if (other.id === target.id || other.status !== 'PENDING' || other.requestType !== 'ISSUE') {
          return;
        }

        const sameTitle = approvedTitle && other.bookName?.trim().toLowerCase() === approvedTitle;

        // Auto-reject ONLY when remaining free copies count for this title is zero or exhausted
        if (sameTitle && remainingFreeCopiesCount !== undefined && remainingFreeCopiesCount <= 0) {
          other.status = 'REJECTED';
          other.resolvedAt = nowIso;
          other.note = `Auto-rejected: All copies of "${target.bookName}" have been issued.`;
        }
      });
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    notifyListeners();

    // Notify backend server and sync updated state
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    notifyListeners();

    apiClient
      .post(`/borrow-requests/${encodeURIComponent(requestId)}/cancel`)
      .then(() => {
        borrowRequestStore.syncWithBackend();
      })
      .catch(() => {});

    return target;
  },

  // Clear all borrow requests completely
  clearAll: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      notifyListeners();
    } catch {
      // Ignored
    }
  },
};

// Listen to cross-tab updates via BroadcastChannel
if (broadcastChannel) {
  broadcastChannel.onmessage = (event) => {
    if (event.data?.type === 'UPDATED') {
      notifyListeners(false);
    }
  };
}

// Listen to storage events from other tabs
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      notifyListeners(false);
    }
  });

  // Real-time Server-Sent Events (SSE) push stream: receives instant (<50ms) push notifications
  const initSseStream = () => {
    if (!('EventSource' in window)) return;
    try {
      const sse = new EventSource(`${API_BASE_URL}/borrow-requests/stream`);
      sse.addEventListener('REQUEST_UPDATE', () => {
        borrowRequestStore.syncWithBackend();
      });
      sse.onerror = () => {
        // EventSource automatically handles reconnection
      };
    } catch {
      // Fallback to high-frequency polling
    }
  };
  initSseStream();

  // Rapid background auto-sync polling (800ms) ensuring sub-second updates across devices
  setInterval(() => {
    if (!document.hidden) {
      borrowRequestStore.syncWithBackend();
    }
  }, 800);

  // Sync immediately when the window gains focus or tab becomes visible
  window.addEventListener('focus', () => {
    borrowRequestStore.syncWithBackend();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      borrowRequestStore.syncWithBackend();
    }
  });
}
