import type { Transaction, TransactionStatus, TransactionType } from '../types';
import type { BorrowRequest } from '../api/borrowRequestStore';

export interface AuditItem {
  key: string;
  idLabel: string;
  category: 'ISSUE' | 'RETURN';
  type: TransactionType;
  status: TransactionStatus;
  bookId?: number;
  bookName: string;
  studentId?: number;
  studentName: string;
  timestamp: string;
  fine: number;
  note?: string;
}

export interface AuditFilter {
  type?: TransactionType | '';
  status?: TransactionStatus | '';
  studentId?: number;
  bookId?: number;
}

/**
 * Merges database/store transactions (ISSUE/RETURN) with approval requests
 * (BORROW_REQUEST/RETURN_REQUEST) and applies Type, Status, Student ID, and Book ID filters.
 */
export const buildAndFilterAuditItems = (
  transactions: Transaction[],
  requests: BorrowRequest[],
  filter: AuditFilter
): AuditItem[] => {
  const txnItems: AuditItem[] = (transactions || []).map((t, idx) => {
    const isReturn = t.transactionType === 'RETURN';
    return {
      key: `txn-${t.externalTxnId || t.id || idx}`,
      idLabel: t.externalTxnId || (t.id ? `TXN-${t.id}` : `TXN-${idx + 1}`),
      category: isReturn ? 'RETURN' : 'ISSUE',
      type: isReturn ? 'RETURN' : 'ISSUE',
      status: (t.transactionStatus || 'SUCCESS').toUpperCase() as TransactionStatus,
      bookId: t.book?.id,
      bookName: t.book?.name || (t.book?.id ? `Book #${t.book.id}` : 'Book'),
      studentId: t.student?.id,
      studentName: t.student?.name || (t.student?.id ? `Student #${t.student.id}` : 'Student'),
      timestamp: t.createdAt || t.dateIssued || t.updatedAt || new Date().toISOString(),
      fine: typeof t.fine === 'number' ? t.fine : 0,
    };
  });

  const reqItems: AuditItem[] = (requests || []).map((r) => {
    const isReturn = r.requestType === 'RETURN';
    return {
      key: `req-${r.id}`,
      idLabel: r.id,
      category: isReturn ? 'RETURN' : 'ISSUE',
      type: isReturn ? 'RETURN_REQUEST' : 'BORROW_REQUEST',
      status: (r.status || 'PENDING').toUpperCase() as TransactionStatus,
      bookId: r.bookId || undefined,
      bookName: r.bookName || (r.bookId ? `Book #${r.bookId}` : 'Book'),
      studentId: r.studentId || undefined,
      studentName: r.studentName || (r.studentId ? `Student #${r.studentId}` : 'Student'),
      timestamp: r.resolvedAt || r.requestedAt || new Date().toISOString(),
      fine: typeof r.fine === 'number' ? r.fine : 0,
      note: r.note,
    };
  });

  let combined = [...txnItems, ...reqItems];

  if (filter.type) {
    if (filter.type === 'ISSUE' || filter.type === 'RETURN') {
      combined = combined.filter((item) => item.category === filter.type);
    } else {
      combined = combined.filter((item) => item.type === filter.type);
    }
  }
  if (filter.status) {
    combined = combined.filter((item) => item.status === filter.status);
  }
  if (filter.studentId !== undefined && !Number.isNaN(filter.studentId)) {
    combined = combined.filter((item) => item.studentId === filter.studentId);
  }
  if (filter.bookId !== undefined && !Number.isNaN(filter.bookId)) {
    combined = combined.filter((item) => item.bookId === filter.bookId);
  }

  combined.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime() || 0;
    const timeB = new Date(b.timestamp).getTime() || 0;
    return timeB - timeA;
  });

  return combined;
};
