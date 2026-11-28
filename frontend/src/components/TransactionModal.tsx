import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Transaction, TransactionStatus, TransactionType, ListTransactionFilter } from '../types';
import { transactionStore } from '../api/transactionStore';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { 
  X, 
  History, 
  Loader2, 
  ArrowDownRight, 
  ArrowUpLeft, 
  BookOpen, 
  User, 
  Calendar, 
  RefreshCw, 
  RotateCcw 
} from 'lucide-react';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({ isOpen, onClose }) => {
  const { role, studentId: loggedInStudentId } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Filters
  const [status, setStatus] = useState<string>('');
  const [type, setType] = useState<string>('');
  const [studentId, setStudentId] = useState<string>('');
  const [bookId, setBookId] = useState<string>('');

  const handleFetch = useCallback(async (isSilent = false) => {
    try {
      if (!isSilent) setLoading(true);

      const filter: ListTransactionFilter = {
        status: status ? (status as TransactionStatus) : undefined,
        transactionType: type ? (type as TransactionType) : undefined,
        studentId: studentId
          ? parseInt(studentId, 10)
          : role === 'STUDENT' && loggedInStudentId
          ? loggedInStudentId
          : undefined,
        bookId: bookId ? parseInt(bookId, 10) : undefined,
      };

      const data = await transactionStore.query(filter);
      setTransactions(data);
    } catch (err: unknown) {
      if (!isSilent) {
        const errorMsg = err instanceof Error ? err.message : 'Error fetching transactions';
        showToast(errorMsg, 'error');
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [status, type, studentId, bookId, role, loggedInStudentId, showToast]);

  // Automatically fetch transactions whenever the modal opens, filters change, or admin updates
  useEffect(() => {
    if (!isOpen) return;

    // Initial load
    handleFetch(false);

    // 1. In-app real-time subscription (fires as soon as admin updates)
    const unsubscribe = transactionStore.subscribe(() => {
      handleFetch(true);
    });

    // 2. Cross-component / cross-tab update event listeners
    const handleUpdate = () => {
      handleFetch(true);
    };
    window.addEventListener('transactions-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    // 3. Periodic background sync while open (detects external backend updates)
    const syncTimer = setInterval(() => {
      handleFetch(true);
    }, 2500);

    return () => {
      unsubscribe();
      window.removeEventListener('transactions-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      clearInterval(syncTimer);
    };
  }, [isOpen, handleFetch]);

  if (!isOpen) return null;

  const handleResetFilters = () => {
    setStatus('');
    setType('');
    setStudentId('');
    setBookId('');
  };

  const totalCount = transactions.length;
  const issueCount = transactions.filter((t) => t.transactionType === 'ISSUE').length;
  const returnCount = transactions.filter((t) => t.transactionType === 'RETURN').length;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shadow-sm">
              <History className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">Transaction Audit</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Sync
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Latest actions by the administrator shown first • Updates automatically in real time
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filters */}
        <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 mb-4 shrink-0 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              >
                <option value="">All Types</option>
                <option value="ISSUE">Issue Only</option>
                <option value="RETURN">Return Only</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              >
                <option value="">All Statuses</option>
                <option value="SUCCESS">Success</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Student ID
              </label>
              <input
                type="number"
                placeholder="e.g. 2"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                Book ID
              </label>
              <input
                type="number"
                placeholder="e.g. 1"
                value={bookId}
                onChange={(e) => setBookId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs">
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
              <span>Total: <strong className="text-slate-800">{totalCount}</strong></span>
              <span>•</span>
              <span className="text-emerald-700">Issues: <strong>{issueCount}</strong></span>
              <span>•</span>
              <span className="text-blue-700">Returns: <strong>{returnCount}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              {(type || status || studentId || bookId) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-700 px-2 py-1 rounded-lg hover:bg-slate-200/60 transition"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
              <button
                onClick={() => handleFetch(false)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition shadow-sm disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                Refresh
              </button>
            </div>
          </div>
        </div>

        {/* Results Area */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          {loading && transactions.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-slate-600" />
              <span className="text-xs">Loading transaction records...</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl p-6 space-y-2">
              <History className="w-8 h-8 text-slate-300 mx-auto mb-1" />
              <p className="text-xs font-semibold text-slate-700">No Transactions Yet</p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                All database and store transactions have been cleared. As soon as you issue or return a book, the action will automatically appear here in real time.
              </p>
              {(type || status || studentId || bookId) && (
                <button
                  onClick={handleResetFilters}
                  className="mt-2 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            transactions.map((t, idx) => {
              const isIssue = t.transactionType === 'ISSUE';
              const formattedDate = t.createdAt
                ? new Date(t.createdAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                : 'Just now';

              return (
                <div
                  key={t.externalTxnId || t.id || idx}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Top line badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        #{idx + 1}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isIssue
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {isIssue ? (
                          <ArrowDownRight className="w-3 h-3" />
                        ) : (
                          <ArrowUpLeft className="w-3 h-3" />
                        )}
                        {t.transactionType}
                      </span>

                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {t.transactionStatus || 'SUCCESS'}
                      </span>

                      <span className="font-mono text-[10px] text-slate-400 truncate">
                        ID: {t.externalTxnId}
                      </span>
                    </div>

                    {/* Book & Student Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                      <div className="flex items-center gap-2 truncate">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate text-slate-800">
                          Book: <strong>{t.book?.name || (t.book?.id ? `Book #${t.book.id}` : 'Book')}</strong>
                          {t.book?.id && <span className="text-slate-400 text-[11px] ml-1">(#{t.book.id})</span>}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 truncate">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate text-slate-800">
                          Borrower: <strong>{t.student?.name || (t.student?.id ? `Student #${t.student.id}` : 'Student')}</strong>
                          {t.student?.id && <span className="text-slate-400 text-[11px] ml-1">(#{t.student.id})</span>}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Timestamp & fine */}
                  <div className="text-right sm:border-l sm:border-slate-100 sm:pl-3 shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1">
                    <div className="flex items-center gap-1 font-medium text-slate-700 text-xs">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{isIssue ? `Issued: ${formattedDate}` : `Returned: ${formattedDate}`}</span>
                    </div>
                    {typeof t.fine === 'number' && t.fine > 0 ? (
                      <span className="text-[11px] font-bold text-rose-600">
                        Fine: ${t.fine}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-slate-400">
                        No Fine
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
