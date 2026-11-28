import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { studentService } from '../api/studentService';
import { bookService } from '../api/bookService';
import { transactionStore } from '../api/transactionStore';
import { borrowRequestStore, BorrowRequest } from '../api/borrowRequestStore';
import { Student, Book, Transaction } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  X,
  UserCheck,
  Search,
  Loader2,
  Calendar,
  Mail,
  MapPin,
  BookOpen,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  ArrowUpLeft,
  Coins,
  BookmarkCheck
} from 'lucide-react';

interface StudentProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({ isOpen, onClose }) => {
  const { studentProfile, studentId, role, username } = useAuth();
  const { showToast } = useToast();

  const [currentProfile, setCurrentProfile] = useState<Student | null>(studentProfile);
  const [searchId, setSearchId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  // Live books, transactions, and borrow requests
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [allRequests, setAllRequests] = useState<BorrowRequest[]>([]);
  const [returningBookId, setReturningBookId] = useState<number | null>(null);

  // Sync books, transactions, and requests
  const syncData = useCallback(async () => {
    try {
      const [booksData, reqsData] = await Promise.all([
        bookService.getAllBooks().catch(() => []),
        borrowRequestStore.syncWithBackend().catch(() => borrowRequestStore.getAll()),
      ]);
      setAllBooks(booksData);
      setAllRequests(reqsData);
      setAllTransactions(transactionStore.getAll());
    } catch {
      // Ignored
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    syncData();

    const unsubReqs = borrowRequestStore.subscribe(() => {
      setAllRequests(borrowRequestStore.getAll());
      syncData();
    });
    const unsubTxns = transactionStore.subscribe(() => {
      setAllTransactions(transactionStore.getAll());
    });

    window.addEventListener('borrow-requests-updated', syncData);
    window.addEventListener('transactions-updated', syncData);

    return () => {
      unsubReqs();
      unsubTxns();
      window.removeEventListener('borrow-requests-updated', syncData);
      window.removeEventListener('transactions-updated', syncData);
    };
  }, [isOpen, syncData]);

  const handleFetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      if (role === 'STUDENT') {
        try {
          const profile = await studentService.getCurrentStudentDetails();
          if (profile) {
            setCurrentProfile(profile);
            return;
          }
        } catch {
          // Fallback below
        }

        const allStudents = await studentService.getAllStudents();
        const uLower = username ? username.toLowerCase() : '';
        const matched = allStudents.find(
          (s) =>
            (studentId && s.id === studentId) ||
            (s.email && s.email.toLowerCase().includes(uLower)) ||
            (s.rollNumber && s.rollNumber.toLowerCase() === uLower) ||
            (s.name && s.name.toLowerCase() === uLower)
        );
        if (matched) {
          setCurrentProfile(matched);
        } else if (studentProfile) {
          setCurrentProfile(studentProfile);
        }
      } else {
        const idNum = parseInt(searchId, 10);
        if (!isNaN(idNum)) {
          const profile = await studentService.getStudentById(idNum);
          setCurrentProfile(profile);
        }
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to fetch student details';
      showToast(errorMsg, 'error', 'Profile Lookup Error');
    } finally {
      setLoading(false);
    }
  }, [role, username, studentId, studentProfile, searchId, showToast]);

  useEffect(() => {
    if (isOpen) {
      if (role === 'STUDENT') {
        if (studentProfile) {
          setCurrentProfile(studentProfile);
        } else {
          handleFetchDetails();
        }
      } else {
        if (studentId) {
          setSearchId(studentId.toString());
        }
        if (studentProfile) {
          setCurrentProfile(studentProfile);
        }
      }
    }
  }, [isOpen, studentProfile, role, studentId, handleFetchDetails]);

  const handleSearchById = async (e: React.FormEvent) => {
    e.preventDefault();
    const idNum = parseInt(searchId, 10);
    if (isNaN(idNum)) {
      showToast('Please enter a valid numeric student ID', 'error');
      return;
    }

    try {
      setLoading(true);
      const profile = await studentService.getStudentById(idNum);
      if (!profile) {
        showToast(`Student with ID #${idNum} not found`, 'info');
      } else {
        setCurrentProfile(profile);
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Lookup failed';
      showToast(errorMsg, 'error', 'Lookup Failed');
    } finally {
      setLoading(false);
    }
  };

  // Filter books currently held by this student (Active Loans)
  const targetStudentId = currentProfile?.id;

  const activeBorrowedBooks = useMemo(() => {
    if (!targetStudentId) return [];
    return allBooks.filter((b) => {
      if (b.isAvailable || !b.student) return false;
      return (
        b.student.id === targetStudentId ||
        (currentProfile?.rollNumber &&
          b.student.rollNumber?.toLowerCase() === currentProfile.rollNumber.toLowerCase()) ||
        (currentProfile?.email &&
          b.student.email?.toLowerCase() === currentProfile.email.toLowerCase())
      );
    });
  }, [allBooks, targetStudentId, currentProfile]);

  // Returned books history for this student
  const returnedBooksHistory = useMemo(() => {
    if (!targetStudentId) return [];

    // Gather from transactions where transactionType === 'RETURN'
    const returnTxns = allTransactions.filter(
      (t) =>
        t.transactionType === 'RETURN' &&
        (t.student?.id === targetStudentId ||
          (currentProfile?.rollNumber &&
            t.student?.rollNumber?.toLowerCase() === currentProfile.rollNumber.toLowerCase()))
    );

    // Also gather approved return requests
    const approvedReturnReqs = allRequests.filter(
      (r) =>
        r.studentId === targetStudentId &&
        r.requestType === 'RETURN' &&
        r.status === 'APPROVED'
    );

    // Combine and deduplicate by book name + return date
    const historyList: {
      id: string;
      bookName: string;
      bookAuthor?: string;
      bookGenre?: string;
      returnedAt: string;
      fine: number;
    }[] = [];

    const seenKeys = new Set<string>();

    returnTxns.forEach((t) => {
      const key = `${t.book?.name || ''}-${t.createdAt ? t.createdAt.substring(0, 10) : ''}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        historyList.push({
          id: t.externalTxnId || `txn-${t.id}`,
          bookName: t.book?.name || 'Library Book',
          bookAuthor: t.book?.author?.name || 'Unknown',
          bookGenre: t.book?.genre || 'SCIENCE',
          returnedAt: t.createdAt || new Date().toISOString(),
          fine: t.fine || 0,
        });
      }
    });

    approvedReturnReqs.forEach((r) => {
      const key = `${r.bookName}-${r.resolvedAt ? r.resolvedAt.substring(0, 10) : ''}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        historyList.push({
          id: r.id,
          bookName: r.bookName,
          bookAuthor: r.bookAuthor || 'Unknown',
          bookGenre: r.bookGenre || 'SCIENCE',
          returnedAt: r.resolvedAt || r.requestedAt,
          fine: r.fine || 0,
        });
      }
    });

    return historyList.sort(
      (a, b) => new Date(b.returnedAt).getTime() - new Date(a.returnedAt).getTime()
    );
  }, [allTransactions, allRequests, targetStudentId, currentProfile]);

  // Compute fine, loan duration, and return pending status for each active book
  const activeBooksWithDetails = useMemo(() => {
    const DURATION_LIMIT_DAYS = 15;
    const FINE_PER_DAY = 2; // ₹2/day
    const now = Date.now();

    return activeBorrowedBooks.map((b) => {
      const issueTxn = allTransactions.find(
        (t) =>
          t.transactionType === 'ISSUE' &&
          t.book?.id === b.id &&
          t.student?.id === targetStudentId
      );

      const issueDateStr =
        issueTxn?.dateIssued || issueTxn?.createdAt || b.updatedAt || b.createdAt;
      const issueTimestamp = new Date(issueDateStr).getTime() || now;
      const dueTimestamp = issueTimestamp + DURATION_LIMIT_DAYS * 24 * 60 * 60 * 1000;

      const diffMs = now - dueTimestamp;
      const isOverdue = diffMs > 0;
      const daysPassed = Math.floor((now - issueTimestamp) / (1000 * 60 * 60 * 24));
      const daysOverdue = isOverdue ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;
      const fine = isOverdue
        ? daysOverdue * FINE_PER_DAY
        : issueTxn?.fine && issueTxn.fine > 0
        ? issueTxn.fine
        : 0;

      const isReturnPending = allRequests.some(
        (r) =>
          r.requestType === 'RETURN' &&
          r.status === 'PENDING' &&
          (r.bookId === b.id ||
            (r.bookName && b.name && r.bookName.trim().toLowerCase() === b.name.trim().toLowerCase())) &&
          r.studentId === targetStudentId
      );

      return {
        book: b,
        issueDate: new Date(issueTimestamp).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        dueDate: new Date(dueTimestamp).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        daysLeft: isOverdue ? 0 : Math.max(0, DURATION_LIMIT_DAYS - daysPassed),
        daysOverdue,
        fine,
        isOverdue,
        isReturnPending,
      };
    });
  }, [activeBorrowedBooks, allTransactions, allRequests, targetStudentId]);

  // Handle return button click inside profile
  const handleProfileReturn = async (book: Book, fine: number) => {
    if (!currentProfile) return;
    try {
      setReturningBookId(book.id);
      const studentObj = {
        id: currentProfile.id,
        name: currentProfile.name,
        rollNumber: currentProfile.rollNumber,
        department: currentProfile.department,
      };
      borrowRequestStore.createReturn(book, studentObj, fine);
      showToast(
        `Return request for "${book.name}" submitted! Awaiting Admin approval.`,
        'info',
        'Return Request Submitted'
      );
      await syncData();
    } finally {
      setReturningBookId(null);
    }
  };

  const totalFinesDue = activeBooksWithDetails.reduce((sum, item) => sum + item.fine, 0);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100/80 text-blue-700 flex items-center justify-center shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base leading-tight">Student Profile</h3>
              <p className="text-xs text-slate-500">
                Membership details, active loans, and return status
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Lookup by Student ID bar: Only for ADMIN, hidden for STUDENT */}
          {role === 'ADMIN' && (
            <form onSubmit={handleSearchById} className="flex gap-2">
              <input
                type="number"
                placeholder="Search Student ID (e.g. 1)"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition"
              >
                <Search className="w-3.5 h-3.5" />
                Lookup
              </button>
            </form>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              <span className="text-xs font-medium">Loading student records...</span>
            </div>
          ) : currentProfile ? (
            <div className="space-y-5">
              {/* Student Identity Card */}
              <div className="bg-gradient-to-br from-blue-50 via-indigo-50/40 to-slate-50 p-4 sm:p-5 rounded-2xl border border-blue-100 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200 shadow-xs">
                    Student ID #{currentProfile.id}
                  </span>
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50/80 px-2.5 py-0.5 rounded-full border border-indigo-100">
                    {currentProfile.department ? currentProfile.department.replace('_', ' ') : 'GENERAL'}
                  </span>
                </div>
                <h4 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
                  {currentProfile.name}
                </h4>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  Roll Number: <span className="font-semibold text-slate-700">{currentProfile.rollNumber}</span>
                </p>

                {/* Email, Country, Joined */}
                <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-slate-100 shadow-2xs">
                    <Mail className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="truncate">{currentProfile.email}</span>
                  </div>

                  {currentProfile.country && (
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-slate-100 shadow-2xs">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{currentProfile.country}</span>
                    </div>
                  )}

                  {currentProfile.createdAt && (
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-white/80 border border-slate-100 shadow-2xs sm:col-span-2">
                      <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Member Since: {new Date(currentProfile.createdAt).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Borrowing Stats Counters */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
                {/* 1. Active Loans */}
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
                    <BookOpen className="w-3 h-3 text-blue-600" />
                    <span>Active Loans</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                    {activeBorrowedBooks.length}{' '}
                    <span className="text-[10px] font-normal text-slate-400">/ 3</span>
                  </div>
                  <div className="text-[10px] font-medium mt-0.5 text-slate-500">
                    {activeBorrowedBooks.length >= 3 ? (
                      <span className="text-rose-600 font-bold">Quota Maxed</span>
                    ) : (
                      <span className="text-emerald-600 font-medium">
                        {3 - activeBorrowedBooks.length} slots left
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. Returned Books */}
                <div className="bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200/80">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Returned</span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-800 mt-1">
                    {returnedBooksHistory.length}
                  </div>
                  <div className="text-[10px] font-medium mt-0.5 text-emerald-700">
                    Successfully restocked
                  </div>
                </div>

                {/* 3. Outstanding Fines */}
                <div className={`p-3 rounded-2xl border ${
                  totalFinesDue > 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200/80 text-slate-700'
                }`}>
                  <div className="text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1">
                    <Coins className="w-3 h-3" />
                    <span>Total Fines</span>
                  </div>
                  <div className={`text-xl sm:text-2xl font-black mt-1 ${
                    totalFinesDue > 0 ? 'text-rose-700' : 'text-slate-900'
                  }`}>
                    ₹{totalFinesDue}
                  </div>
                  <div className="text-[10px] font-medium mt-0.5">
                    {totalFinesDue > 0 ? 'Overdue fine due' : 'No overdue fines'}
                  </div>
                </div>
              </div>

              {/* SECTION: Currently Borrowed Books (Active Loans) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                    <BookmarkCheck className="w-4 h-4 text-blue-600" />
                    <span>Currently Borrowed Books ({activeBorrowedBooks.length})</span>
                  </div>
                  <span className="text-[11px] text-slate-400">15-day loan policy</span>
                </div>

                {activeBooksWithDetails.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 text-center text-xs text-slate-500 space-y-1">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto" />
                    <p className="font-semibold text-slate-700">No Active Book Loans</p>
                    <p className="text-[11px] text-slate-400">
                      All borrowed books have been returned. You have full 3 borrowing quotas available.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeBooksWithDetails.map((item) => (
                      <div
                        key={item.book.id}
                        className={`p-3 rounded-2xl border transition shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                          item.isReturnPending
                            ? 'bg-amber-50/50 border-amber-200'
                            : item.isOverdue
                            ? 'bg-rose-50/50 border-rose-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900 text-xs truncate">
                              {item.book.name}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              ID #{item.book.id}
                            </span>
                            {item.isReturnPending ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Return Pending Approval
                              </span>
                            ) : item.isOverdue ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                Overdue (₹{item.fine} fine)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Active Loan
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                            <span>Author: <strong className="text-slate-700">{item.book.author?.name || 'Unknown'}</strong></span>
                            <span>Borrowed: <strong>{item.issueDate}</strong></span>
                            <span>Due: <strong className={item.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>{item.dueDate}</strong></span>
                          </div>
                        </div>

                        {/* Return Action */}
                        {role === 'STUDENT' && (
                          <div className="shrink-0 self-end sm:self-auto">
                            {item.isReturnPending ? (
                              <button
                                disabled
                                className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-semibold cursor-not-allowed opacity-80 inline-flex items-center gap-1"
                              >
                                <Clock className="w-3 h-3" />
                                Return Pending
                              </button>
                            ) : (
                              <button
                                onClick={() => handleProfileReturn(item.book, item.fine)}
                                disabled={returningBookId === item.book.id}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition shadow-xs inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                {returningBookId === item.book.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <ArrowUpLeft className="w-3 h-3" />
                                )}
                                Return Book
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECTION: Returned Books History */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                    <RotateCcw className="w-4 h-4 text-emerald-600" />
                    <span>Returned Books & History ({returnedBooksHistory.length})</span>
                  </div>
                  <span className="text-[11px] text-slate-400">Inventory restocked</span>
                </div>

                {returnedBooksHistory.length === 0 ? (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-center text-xs text-slate-400">
                    No returned book records yet for this student.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {returnedBooksHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-slate-800 truncate">
                            {item.bookName}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            By {item.bookAuthor} • Returned on {new Date(item.returnedAt).toLocaleDateString()}
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5">
                          {item.fine > 0 && (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                              Fine: ₹{item.fine}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Returned
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Policy Footer Notice */}
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 leading-snug flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>Issuance Rule:</strong> Students can borrow a maximum of 3 books simultaneously for up to 15 days. Late returns accrue ₹2/day fine.
                </span>
              </div>
            </div>
          ) : (
            <div className="text-center py-10 text-xs text-slate-500">
              No student record available. Enter a student ID above to lookup.
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
