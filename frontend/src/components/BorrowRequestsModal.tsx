import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  borrowRequestStore,
  BorrowRequest,
  formatRemainingApprovalTime,
  getRemainingApprovalMs,
} from '../api/borrowRequestStore';
import { transactionStore } from '../api/transactionStore';
import { bookService } from '../api/bookService';
import { transactionService } from '../api/transactionService';
import { useToast } from '../context/ToastContext';
import {
  X,
  Inbox,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  GraduationCap,
  Loader2,
  Calendar,
  ArrowDownRight,
  ArrowUpLeft,
  Coins,
  AlertTriangle,
} from 'lucide-react';

import { Book } from '../types';

interface BorrowRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
}

export const BorrowRequestsModal: React.FC<BorrowRequestsModalProps> = ({
  isOpen,
  onClose,
  onRefresh,
}) => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<BorrowRequest[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [isLoadingBooks, setIsLoadingBooks] = useState(true);
  const [activeTab, setActiveTab] = useState<'ALL_PENDING' | 'BORROW' | 'RETURN' | 'ALL'>('ALL_PENDING');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNow(currentNow);
      borrowRequestStore.pruneExpired();
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  const loadRequests = () => {
    setRequests(borrowRequestStore.getAll());
  };

  const loadBooks = async (isSilent = false) => {
    try {
      if (!isSilent && books.length === 0) {
        setIsLoadingBooks(true);
      }
      const bList = await bookService.getAllBooks();
      setBooks(bList);
    } catch (e) {
      console.warn('Could not load books for request modal', e);
    } finally {
      setIsLoadingBooks(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadRequests();
      loadBooks(books.length > 0);
      borrowRequestStore.syncWithBackend().then((latest) => {
        if (latest) setRequests(latest);
      });

      // Ultra-rapid 600ms live sync while modal is open so newly submitted requests pop up instantaneously
      const liveInterval = setInterval(() => {
        borrowRequestStore.syncWithBackend().then((latest) => {
          if (latest) setRequests(latest);
        });
      }, 600);

      const unsubscribe = borrowRequestStore.subscribe(loadRequests);
      return () => {
        clearInterval(liveInterval);
        unsubscribe();
      };
    }
  }, [isOpen]);

  const isCopyAvailable = (b: Book): boolean => {
    const hasStudent = b.student && b.student.id !== undefined && b.student.id !== null;
    if (hasStudent) return false;
    return b.isAvailable === true || (b.isAvailable as unknown) === 1 || String(b.isAvailable).toLowerCase() === 'true';
  };

  const getBookCopyInfo = (bookTitle: string, fallbackBookId: number) => {
    const titleNorm = (bookTitle || '').trim().toLowerCase();
    let copies = books.filter((b) => (b.name || '').trim().toLowerCase() === titleNorm);

    // If no copies matched directly by title, resolve through fallbackBookId to find correct catalog title
    if (copies.length === 0 && fallbackBookId) {
      const fallbackBook = books.find((b) => b.id === fallbackBookId);
      if (fallbackBook && fallbackBook.name) {
        const fallbackTitleNorm = fallbackBook.name.trim().toLowerCase();
        copies = books.filter((b) => (b.name || '').trim().toLowerCase() === fallbackTitleNorm);
      }
    }

    copies.sort((a, b) => a.id - b.id);
    const availableCopies = copies.filter(isCopyAvailable);
    const nextFreeCopy = availableCopies.length > 0 ? availableCopies[0] : null;
    const nextCopyIndex = nextFreeCopy
      ? copies.findIndex((c) => c.id === nextFreeCopy.id) + 1
      : 0;

    return {
      totalCopies: copies.length,
      availableCount: availableCopies.length,
      nextFreeCopy,
      nextCopyIndex,
      copies,
    };
  };

  const handleApprove = async (req: BorrowRequest) => {
    try {
      setProcessingId(req.id);
      const allBooks = await bookService.getAllBooks();

      if (req.requestType === 'RETURN') {
        const targetBook = allBooks.find((b) => b.id === req.bookId);

        // 1. Approve return via store (which awaits backend POST /borrow-requests/{id}/approve)
        await borrowRequestStore.approve(req.id);

        // 2. Direct fallback to ensure the physical book in MySQL is marked returned if still held
        try {
          const freshBooks = await bookService.getAllBooks();
          const issuedCopy = freshBooks.find(
            (b) =>
              !b.isAvailable &&
              b.student?.id === req.studentId &&
              (b.id === req.bookId ||
                (b.name && req.bookName && b.name.trim().toLowerCase() === req.bookName.trim().toLowerCase()))
          );
          if (issuedCopy) {
            await transactionService.returnBook(req.studentId, issuedCopy.id);
          }
        } catch {
          // Handled or already returned
        }

        transactionStore.record(
          'RETURN',
          `txn-ret-appr-${Date.now()}`,
          {
            id: req.studentId,
            name: req.studentName,
            rollNumber: req.studentRollNumber || `CS-${req.studentId}`,
            department: (req.studentDepartment as any) || 'COMPUTER_SCIENCE',
          },
          targetBook || {
            id: req.bookId,
            name: req.bookName,
            genre: (req.bookGenre as any) || 'SCIENCE',
          },
          req.fine || 0
        );

        showToast(
          `Return approved! "${req.bookName}" returned by ${req.studentName}.${
            req.fine && req.fine > 0 ? ` Fine of ₹${req.fine} recorded.` : ''
          }`,
          'success',
          'Return Approved'
        );
      } else {
        const titleNorm = (req.bookName || '').trim().toLowerCase();

        // Check if student already holds an active copy of this book title
        const alreadyHasActiveCopy = allBooks.some(
          (b) =>
            !b.isAvailable &&
            b.student?.id === req.studentId &&
            b.name &&
            b.name.trim().toLowerCase() === titleNorm
        );
        if (alreadyHasActiveCopy) {
          showToast(
            `Cannot approve request: ${req.studentName} already has an active copy of "${req.bookName}" issued. Students cannot borrow more than one copy of the same title.`,
            'error',
            'Duplicate Title Not Allowed'
          );
          return;
        }

        // Find next free copy available in the library for this book title
        let copiesOfThisBook = allBooks.filter(
          (b) => (b.name || '').trim().toLowerCase() === titleNorm
        );

        if (copiesOfThisBook.length === 0 && req.bookId) {
          const directMatch = allBooks.find((b) => b.id === req.bookId);
          if (directMatch && directMatch.name) {
            const fallbackNorm = directMatch.name.trim().toLowerCase();
            copiesOfThisBook = allBooks.filter((b) => (b.name || '').trim().toLowerCase() === fallbackNorm);
          }
        }

        // Sort copies by ID ascending so Copy #1, #2, #3 are in sequence
        copiesOfThisBook.sort((a, b) => a.id - b.id);

        const availableCopies = copiesOfThisBook.filter(isCopyAvailable);
        const nextFreeCopy = availableCopies.length > 0 ? availableCopies[0] : null;

        if (!nextFreeCopy) {
          showToast(
            `Cannot approve request: All ${copiesOfThisBook.length} copies of "${req.bookName}" are currently borrowed. No free copy is available in the library right now.`,
            'error',
            'No Free Copy Available'
          );
          return;
        }

        const copyIndex = copiesOfThisBook.findIndex((c) => c.id === nextFreeCopy.id) + 1;
        const copyDisplay = `Copy #${copyIndex} (Book ID #${nextFreeCopy.id})`;

        // Count remaining free copies after this one is issued
        const freeCopiesAfterThis = availableCopies.length - 1;

        // Approve through store and backend API (backend handles issue transaction with idempotency)
        await borrowRequestStore.approve(
          req.id,
          nextFreeCopy.id,
          `Approved with ${copyDisplay}`,
          freeCopiesAfterThis
        );

        transactionStore.record(
          'ISSUE',
          `txn-issue-appr-${Date.now()}`,
          {
            id: req.studentId,
            name: req.studentName,
            rollNumber: req.studentRollNumber || `CS-${req.studentId}`,
            department: (req.studentDepartment as any) || 'COMPUTER_SCIENCE',
          },
          nextFreeCopy
        );

        showToast(
          `Borrow request approved! Assigned ${copyDisplay} of "${req.bookName}" to ${req.studentName}.`,
          'success',
          'Borrow Approved'
        );
      }

      await loadBooks(true);
      await onRefresh();
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : 'Failed to approve request';
      showToast(errorMsg, 'error', 'Approval Failed');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (req: BorrowRequest) => {
    await borrowRequestStore.reject(req.id, 'Rejected by Admin');
    window.dispatchEvent(new CustomEvent('borrow-requests-updated'));
    showToast(
      `${req.requestType === 'RETURN' ? 'Return' : 'Borrow'} request for "${req.bookName}" by ${req.studentName} was rejected.`,
      'info',
      'Request Rejected'
    );
  };

  if (!isOpen) return null;

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const pendingBorrows = pendingRequests.filter((r) => r.requestType === 'ISSUE');
  const pendingReturns = pendingRequests.filter((r) => r.requestType === 'RETURN');

  const displayedRequests =
    activeTab === 'ALL_PENDING'
      ? pendingRequests
      : activeTab === 'BORROW'
      ? pendingBorrows
      : activeTab === 'RETURN'
      ? pendingReturns
      : requests;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-sm">
              <Inbox className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">
                  Book Borrow &amp; Return Requests
                </h3>
                {pendingRequests.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    {pendingRequests.length} Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Review and approve student book borrowing and return requests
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

        {/* Tab switch */}
        <div className="flex items-center gap-1.5 pt-4 pb-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('ALL_PENDING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'ALL_PENDING'
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Pending ({pendingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('BORROW')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'BORROW'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Borrow Requests ({pendingBorrows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('RETURN')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'RETURN'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Return Requests ({pendingReturns.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'ALL'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            History ({requests.length})
          </button>
        </div>

        {/* Requests List */}
        <div className="flex-1 overflow-y-auto py-3 space-y-3">
          {displayedRequests.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <Inbox className="w-10 h-10 mx-auto stroke-1 opacity-50" />
              <p className="text-sm font-medium text-slate-600">
                No requests found in this view
              </p>
              <p className="text-xs text-slate-400">
                When students request to borrow or return books, their requests will appear here for your approval.
              </p>
            </div>
          ) : (
            displayedRequests.map((req) => {
              const isProcessing = processingId === req.id;
              const isReturn = req.requestType === 'RETURN';
              const copyInfo = !isReturn ? getBookCopyInfo(req.bookName, req.bookId) : null;
              const hasNoFreeCopies =
                !isReturn &&
                !isLoadingBooks &&
                copyInfo !== null &&
                copyInfo.totalCopies > 0 &&
                copyInfo.availableCount === 0;
              const studentAlreadyHasCopy =
                !isReturn &&
                books.some(
                  (b: Book) =>
                    !b.isAvailable &&
                    b.student?.id === req.studentId &&
                    b.name &&
                    b.name.trim().toLowerCase() === (req.bookName || '').trim().toLowerCase()
                );

              const dateFormatted = new Date(req.requestedAt).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={req.id}
                  className={`p-4 rounded-2xl border transition shadow-sm space-y-3 ${
                    isReturn
                      ? 'border-purple-200/90 bg-white hover:border-purple-300'
                      : 'border-slate-200/90 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Request Type Badge */}
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                            isReturn
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          {isReturn ? (
                            <>
                              <ArrowUpLeft className="w-3 h-3 text-purple-600" /> Return Request
                            </>
                          ) : (
                            <>
                              <ArrowDownRight className="w-3 h-3 text-blue-600" /> Borrow Request
                            </>
                          )}
                        </span>

                        <span className="font-bold text-slate-900 text-sm">
                          {req.bookName}
                        </span>

                        {req.bookGenre && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 uppercase">
                            {req.bookGenre.replace('_', ' ')}
                          </span>
                        )}

                        {/* Physical copy status / next free copy indicator */}
                        {isReturn ? (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            Book #{req.bookId}
                          </span>
                        ) : req.status === 'APPROVED' ? (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                            Issued Book #{req.bookId}
                          </span>
                        ) : copyInfo && copyInfo.nextFreeCopy ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Next Free: Copy #{copyInfo.nextCopyIndex} (ID #{copyInfo.nextFreeCopy.id})
                          </span>
                        ) : hasNoFreeCopies ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                            0 Free ({copyInfo?.totalCopies} Borrowed)
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            Book #{req.bookId}
                          </span>
                        )}

                        {studentAlreadyHasCopy && req.status === 'PENDING' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">
                            Already Holds 1 Copy
                          </span>
                        )}

                        {!isReturn && copyInfo && copyInfo.totalCopies > 0 && req.status === 'PENDING' && (
                          <span className="text-[10px] text-slate-500 font-medium">
                            • {copyInfo.availableCount} of {copyInfo.totalCopies} copies free
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        Author: <strong className="text-slate-700">{req.bookAuthor}</strong>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className="shrink-0 flex items-center gap-1.5">
                      {isReturn && req.fine && req.fine > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          <Coins className="w-3 h-3 text-rose-600" />
                          Fine: ₹{req.fine}
                        </span>
                      ) : null}

                      {req.status === 'PENDING' && (() => {
                        const countdown = formatRemainingApprovalTime(req.requestedAt, now);
                        const remainingMs = getRemainingApprovalMs(req.requestedAt, now);
                        const isUrgent = remainingMs > 0 && remainingMs < 60 * 60 * 1000;
                        return (
                          <>
                            {countdown && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-1 rounded-full border ${
                                  isUrgent
                                    ? 'text-rose-700 bg-rose-50 border-rose-200'
                                    : 'text-slate-700 bg-slate-100 border-slate-200'
                                }`}
                                title="Pending request automatically deletes after 24 hours"
                              >
                                <Clock className="w-3 h-3" />
                                {countdown}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 animate-pulse">
                              <Clock className="w-3 h-3 text-amber-600" />
                              Pending Approval
                            </span>
                          </>
                        );
                      })()}
                      {req.status === 'APPROVED' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Approved
                        </span>
                      )}
                      {req.status === 'REJECTED' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                          <XCircle className="w-3 h-3 text-rose-600" />
                          Rejected
                        </span>
                      )}
                      {req.status === 'CANCELLED' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                          Cancelled
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Student Details & Timestamp */}
                  <div className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-100 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-slate-700">
                      <span className="flex items-center gap-1 font-semibold text-slate-900">
                        <User className="w-3.5 h-3.5 text-blue-600" />
                        {req.studentName}
                      </span>
                      <span>•</span>
                      <span className="text-slate-500">ID #{req.studentId}</span>
                      {req.studentRollNumber && (
                        <>
                          <span>•</span>
                          <span className="text-slate-600">Roll: {req.studentRollNumber}</span>
                        </>
                      )}
                      {req.studentDepartment && (
                        <>
                          <span>•</span>
                          <span className="text-emerald-700 flex items-center gap-1">
                            <GraduationCap className="w-3 h-3 inline" />
                            {req.studentDepartment}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Calendar className="w-3 h-3" />
                      <span>{dateFormatted}</span>
                    </div>
                  </div>

                  {/* Resolution Note if any */}
                  {req.note && (
                    <div className="text-[11px] text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                      <strong>Resolution Note:</strong> {req.note}
                    </div>
                  )}

                  {/* Warning if no free copy available */}
                  {hasNoFreeCopies && req.status === 'PENDING' && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        All {copyInfo?.totalCopies} copies of "{req.bookName}" are currently borrowed. You cannot approve this request until a copy is returned or a new copy is added to inventory.
                      </span>
                    </div>
                  )}

                  {/* Warning if student already holds a copy */}
                  {studentAlreadyHasCopy && req.status === 'PENDING' && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        {req.studentName} already holds an active copy of "{req.bookName}". Multiple copies of the same book title cannot be issued to the same student.
                      </span>
                    </div>
                  )}

                  {/* Actions for PENDING */}
                  {req.status === 'PENDING' && (
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReject(req)}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800 hover:bg-rose-50 rounded-xl border border-rose-200 transition disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(req)}
                        disabled={isProcessing || hasNoFreeCopies || studentAlreadyHasCopy}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white rounded-xl transition shadow-sm disabled:opacity-50 ${
                          hasNoFreeCopies || studentAlreadyHasCopy
                            ? 'bg-slate-400 cursor-not-allowed shadow-none'
                            : isReturn
                            ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-600/20'
                            : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                        }`}
                      >
                        {isProcessing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {studentAlreadyHasCopy
                          ? 'Already Holds 1 Copy'
                          : hasNoFreeCopies
                          ? 'No Free Copies Available'
                          : isReturn
                          ? 'Approve & Accept Return'
                          : copyInfo && copyInfo.nextFreeCopy
                          ? `Approve & Issue Next Free Copy (#${copyInfo.nextCopyIndex})`
                          : 'Approve & Issue Next Free Copy'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            {pendingRequests.length} pending request(s) ({pendingBorrows.length} borrows, {pendingReturns.length} returns)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
