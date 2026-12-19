import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Book, Transaction } from '../types';
import { bookService } from '../api/bookService';
import { transactionService } from '../api/transactionService';
import { transactionStore } from '../api/transactionStore';
import {
  borrowRequestStore,
  BorrowRequest,
  formatRemainingApprovalTime,
  getRemainingApprovalMs,
} from '../api/borrowRequestStore';
import { BookCard } from './BookCard';
import { GroupedBookCard, BookGroup } from './GroupedBookCard';
import { CopiesModal } from './CopiesModal';
import { StudentBorrowedBookCard } from './StudentBorrowedBookCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { 
  RefreshCw, 
  Layers, 
  BookCheck, 
  AlertCircle, 
  AlertTriangle,
  Loader2, 
  X, 
  BookOpen, 
  User, 
  LayoutGrid, 
  Copy,
  Clock,
  Coins,
  BookmarkCheck,
  ShieldAlert
} from 'lucide-react';

interface BookListProps {
  onOpenIssueModal: (book: Book) => void;
  onAddCopy?: (book: Book) => void;
  refreshTrigger: number;
}

export const BookList: React.FC<BookListProps> = ({ 
  onOpenIssueModal, 
  onAddCopy, 
  refreshTrigger 
}) => {
  const { isAuthenticated, role, studentId, studentProfile, username } = useAuth();
  const { showToast } = useToast();

  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Student view tab: 'borrowed' (default), 'pending' (requests awaiting admin), 'catalog'
  const [studentTab, setStudentTab] = useState<'borrowed' | 'pending' | 'catalog'>('borrowed');
  const [allRequests, setAllRequests] = useState<BorrowRequest[]>([]);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (role !== 'STUDENT' || studentTab !== 'pending') return;
    setNow(Date.now());
    const timer = setInterval(() => {
      setNow(Date.now());
      borrowRequestStore.pruneExpired();
    }, 1000);
    return () => clearInterval(timer);
  }, [role, studentTab]);

  // Two separate search filters
  const [titleQuery, setTitleQuery] = useState('');
  const [authorQuery, setAuthorQuery] = useState('');

  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'copies' | 'grouped'>('copies');
  const [selectedGroupTitle, setSelectedGroupTitle] = useState<string | null>(null);

  const fetchBooks = useCallback(async (isSilent = false) => {
    try {
      if (!isSilent && allBooks.length === 0) {
        setLoading(true);
      }
      const data = await bookService.getAllBooks();
      setAllBooks(data);
    } catch (err: unknown) {
      if (!isSilent) {
        const errorMsg = err instanceof Error ? err.message : 'Failed to load books';
        showToast(errorMsg, 'error', 'Network Error');
      }
    } finally {
      setLoading(false);
    }
  }, [allBooks.length, showToast]);

  const handleManualRefresh = async () => {
    try {
      setIsManualRefreshing(true);
      await fetchBooks(true);
    } finally {
      setIsManualRefreshing(false);
    }
  };

  useEffect(() => {
    fetchBooks(allBooks.length > 0);
  }, [fetchBooks, refreshTrigger]);

  // Synchronize transaction store, borrow request store, and auto-reload books silently without page reload
  useEffect(() => {
    const syncTxns = () => {
      setTransactions(transactionStore.getAll());
    };
    const syncReqs = () => {
      setAllRequests(borrowRequestStore.getAll());
    };
    const handleRemoteChange = () => {
      syncTxns();
      syncReqs();
      fetchBooks(true); // Smooth background update: in-place, zero flash or reload!
    };

    syncTxns();
    syncReqs();
    if (isAuthenticated && role !== 'GUEST') {
      transactionStore.syncWithBackend().then(setTransactions).catch(() => {});
    }

    const unsubTxns = transactionStore.subscribe(handleRemoteChange);
    const unsubReqs = borrowRequestStore.subscribe(handleRemoteChange);
    window.addEventListener('borrow-requests-updated', handleRemoteChange);
    window.addEventListener('transactions-updated', handleRemoteChange);

    return () => {
      unsubTxns();
      unsubReqs();
      window.removeEventListener('borrow-requests-updated', handleRemoteChange);
      window.removeEventListener('transactions-updated', handleRemoteChange);
    };
  }, [fetchBooks, isAuthenticated, role]);

  // Whenever user signs in, logs out, or switches role/account, reset view to the usual home page
  useEffect(() => {
    setSelectedGroupTitle(null);
    setSelectedGenre('ALL');
    setTitleQuery('');
    setAuthorQuery('');
    setViewMode('copies');
    setStudentTab('borrowed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isAuthenticated, username, role]);

  const handleGenreChange = (genre: string) => {
    setSelectedGenre(genre);
  };

  const handleClearFilters = () => {
    setSelectedGenre('ALL');
    setTitleQuery('');
    setAuthorQuery('');
  };

  // Resolve current student ID accurately
  const currentStudentId = studentId || studentProfile?.id;

  // Filter books currently borrowed by this student
  const isBookBorrowedByMe = useCallback((b: Book) => {
    if (b.isAvailable || !b.student) return false;
    if (currentStudentId && b.student.id === currentStudentId) return true;
    if (studentProfile?.rollNumber && b.student.rollNumber?.toLowerCase() === studentProfile.rollNumber.toLowerCase()) return true;
    if (studentProfile?.email && b.student.email?.toLowerCase() === studentProfile.email.toLowerCase()) return true;
    if (username && b.student.name?.toLowerCase() === username.toLowerCase()) return true;
    return false;
  }, [currentStudentId, studentProfile, username]);

  const myBorrowedBooks = useMemo(() => {
    return allBooks.filter(isBookBorrowedByMe);
  }, [allBooks, isBookBorrowedByMe]);

  const myPendingRequests = useMemo(() => {
    if (role !== 'STUDENT' || !currentStudentId) return [];
    return allRequests.filter(
      (r) => r.studentId === currentStudentId && r.status === 'PENDING'
    );
  }, [allRequests, role, currentStudentId]);

  // Compute fine, loan duration, and due dates for each borrowed book
  const borrowedBooksDetails = useMemo(() => {
    const DURATION_LIMIT_DAYS = 15;
    const FINE_PER_DAY = 2; // ₹2/day
    const now = Date.now();

    return myBorrowedBooks.map((b) => {
      const issueTxn = transactions.find(
        (t) =>
          t.transactionType === 'ISSUE' &&
          t.book?.id === b.id &&
          (t.student?.id === currentStudentId ||
            (studentProfile?.rollNumber &&
              t.student?.rollNumber?.toLowerCase() === studentProfile.rollNumber.toLowerCase()))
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
      const isUnderFine = fine > 0;
      const daysLeft = isOverdue ? 0 : Math.max(0, DURATION_LIMIT_DAYS - daysPassed);

      const formattedIssueDate = new Date(issueTimestamp).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const formattedDueDate = new Date(dueTimestamp).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const isReturnPending = allRequests.some(
        (r) =>
          r.requestType === 'RETURN' &&
          r.status === 'PENDING' &&
          r.bookId === b.id &&
          r.studentId === currentStudentId
      );

      return {
        book: b,
        issueDateStr: formattedIssueDate,
        dueDateStr: formattedDueDate,
        daysPassed,
        daysLeft,
        daysOverdue,
        fine,
        isUnderFine,
        isReturnPending,
      };
    });
  }, [myBorrowedBooks, transactions, currentStudentId, studentProfile, allRequests]);

  // Number of books currently under fine for this student
  const booksUnderFineCount = useMemo(() => {
    return borrowedBooksDetails.filter((d) => d.isUnderFine).length;
  }, [borrowedBooksDetails]);

  // Total fine sum accrued
  const totalFineAmount = useMemo(() => {
    return borrowedBooksDetails.reduce((sum, d) => sum + d.fine, 0);
  }, [borrowedBooksDetails]);

  // Handle return from student borrowed view
  const handleStudentReturn = async (book: Book, calculatedFine: number) => {
    if (!isAuthenticated || role === 'GUEST') {
      showToast('You must be logged in with user credentials to return books.', 'error');
      return;
    }

    const sId = book.student?.id || currentStudentId;
    if (!sId) {
      showToast('Could not resolve student account for return', 'error');
      return;
    }

    if (role === 'STUDENT') {
      const existing = borrowRequestStore.getPendingReturnForBookAndStudent(book.id, sId);
      if (existing) {
        showToast('You already have a pending return request for this book awaiting approval.', 'info');
        return;
      }

      const studentObj = {
        id: sId,
        name: studentProfile?.name || username || `Student #${sId}`,
        email: studentProfile?.email || '',
        rollNumber: studentProfile?.rollNumber || '',
      };

      borrowRequestStore.createReturn(book, studentObj, calculatedFine);
      showToast(
        `Return request submitted for "${book.name}"! Waiting for Admin approval.`,
        'info',
        'Return Request Submitted'
      );
      return;
    }

    try {
      const returnTxnId = await transactionService.returnBook(sId, book.id);
      transactionStore.record(
        'RETURN',
        returnTxnId || `txn-return-${Date.now()}`,
        book.student || { id: sId, name: studentProfile?.name || `Student #${sId}` },
        book,
        calculatedFine
      );

      if (calculatedFine > 0) {
        showToast(
          `Book "${book.name}" returned successfully! Overdue fine of ₹${calculatedFine} recorded.`,
          'info',
          'Book Returned with Overdue Fine'
        );
      } else {
        showToast(`Book "${book.name}" returned successfully on time!`, 'success');
      }

      await fetchBooks(true);
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to return book';
      showToast(errorMsg, 'error', 'Return Failed');
    }
  };

  // Filter student borrowed books with active search query & genre
  const displayedBorrowedBooks = useMemo(() => {
    let list = borrowedBooksDetails;

    if (selectedGenre !== 'ALL') {
      list = list.filter((item) => item.book.genre === selectedGenre);
    }

    const tQuery = titleQuery.trim().toLowerCase();
    const aQuery = authorQuery.trim().toLowerCase();

    if (tQuery) {
      list = list.filter((item) => item.book.name.toLowerCase().includes(tQuery));
    }

    if (aQuery) {
      list = list.filter((item) => item.book.author?.name?.toLowerCase().includes(aQuery));
    }

    return list;
  }, [borrowedBooksDetails, selectedGenre, titleQuery, authorQuery]);

  // Map of all copies grouped by book title (normalized lowercase) for admin / catalog view
  const titleCopyMap = useMemo(() => {
    const map = new Map<string, Book[]>();
    for (const b of allBooks) {
      const key = b.name.trim().toLowerCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(b);
    }
    return map;
  }, [allBooks]);

  // Dynamically derive all available genres from catalog books
  const availableGenres = useMemo(() => {
    const set = new Set<string>(['ALL', 'SCIENCE', 'FICTIONAL', 'NON_FICTIONAL']);
    allBooks.forEach((b) => {
      if (b.genre && b.genre.trim()) {
        set.add(b.genre.trim().toUpperCase());
      }
    });
    return Array.from(set);
  }, [allBooks]);

  // Real-time as-you-type search matching with two separate filters
  const displayedBooks = useMemo(() => {
    let list = allBooks;

    if (selectedGenre !== 'ALL') {
      list = list.filter((b) => b.genre === selectedGenre);
    }

    const tQuery = titleQuery.trim().toLowerCase();
    const aQuery = authorQuery.trim().toLowerCase();

    if (tQuery) {
      list = list.filter((b) => b.name.toLowerCase().includes(tQuery));
    }

    if (aQuery) {
      list = list.filter((b) => b.author?.name?.toLowerCase().includes(aQuery));
    }

    return list;
  }, [allBooks, selectedGenre, titleQuery, authorQuery]);

  // Consolidated groups for the "Grouped by Title" view
  const groupedBooks = useMemo(() => {
    const map = new Map<string, BookGroup>();

    for (const b of displayedBooks) {
      const key = b.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: b.name,
          genre: b.genre,
          author: b.author,
          copies: [],
        });
      }
      map.get(key)!.copies.push(b);
    }

    return Array.from(map.values());
  }, [displayedBooks]);

  // Dynamically resolve activeGroup from fresh allBooks state
  const activeGroup = useMemo(() => {
    if (!selectedGroupTitle) return null;
    const key = selectedGroupTitle.trim().toLowerCase();
    const copies = allBooks.filter((b) => b.name.trim().toLowerCase() === key);
    if (copies.length === 0) return null;
    return {
      name: copies[0].name,
      genre: copies[0].genre,
      author: copies[0].author,
      copies,
    };
  }, [allBooks, selectedGroupTitle]);

  const totalCopiesCount = allBooks.length;
  const uniqueTitlesCount = titleCopyMap.size;
  const availableCopiesCount = allBooks.filter((b) => b.isAvailable).length;
  const issuedCopiesCount = totalCopiesCount - availableCopiesCount;
  const hasMultipleCopies = totalCopiesCount > uniqueTitlesCount;

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats: Tailored for Student vs Admin/Guest */}
      {isAuthenticated && role === 'STUDENT' ? (
        /* Student Dashboard: Replaced with Books Borrowed and Books Under Fine */
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* 1. Books Borrowed */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-blue-600 uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Books Borrowed</span>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {myBorrowedBooks.length}{' '}
                <span className="text-xs font-normal text-slate-500">/ 3 max allowed</span>
              </div>
              <div className="text-[11px] mt-1 font-medium">
                {myBorrowedBooks.length >= 3 ? (
                  <span className="text-amber-600 font-semibold">Maximum limit reached (3/3)</span>
                ) : (
                  <span className="text-emerald-600">
                    {3 - myBorrowedBooks.length} borrowing quota remaining
                  </span>
                )}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <BookmarkCheck className="w-5 h-5" />
            </div>
          </div>

          {/* 2. Number of Books Under Fine */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div
                className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                  booksUnderFineCount > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Books Under Fine</span>
              </div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  booksUnderFineCount > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {booksUnderFineCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  {booksUnderFineCount === 1 ? 'book' : 'books'}
                </span>
              </div>
              <div className="text-[11px] mt-1 font-medium">
                {booksUnderFineCount > 0 ? (
                  <span className="text-rose-600 font-semibold">
                    Overdue past 15-day borrowing limit
                  </span>
                ) : (
                  <span className="text-emerald-600">No overdue books • Clean record</span>
                )}
              </div>
            </div>
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                booksUnderFineCount > 0
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              {booksUnderFineCount > 0 ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
          </div>

          {/* 3. Total Fine Accrued */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <div
                className={`text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                  totalFineAmount > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Total Fine Due</span>
              </div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  totalFineAmount > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                ₹{totalFineAmount}
              </div>
              <div className="text-[11px] mt-1 font-medium">
                {totalFineAmount > 0 ? (
                  <span className="text-rose-600 font-semibold">Overdue rate: ₹2/day</span>
                ) : (
                  <span className="text-emerald-600">No outstanding fines</span>
                )}
              </div>
            </div>
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                totalFineAmount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Coins className="w-5 h-5" />
            </div>
          </div>
        </div>
      ) : (
        /* Admin / Guest Dashboard: Catalog Inventory, Available to Borrow, Currently Borrowed */
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between gap-3 hover:shadow-md transition">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <span>Catalog Inventory</span>
                {hasMultipleCopies && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Multi-Copy
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  {totalCopiesCount}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  total copies ({uniqueTitlesCount} titles)
                </span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between gap-3 hover:shadow-md transition">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
                Available to Borrow
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-2xl font-black text-emerald-700 tracking-tight">
                  {availableCopiesCount}
                </span>
                <span className="text-xs text-emerald-600 font-medium">
                  ready for students
                </span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0 shadow-xs">
              <BookCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between gap-3 hover:shadow-md transition">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
                Currently Borrowed
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-2xl font-black text-rose-700 tracking-tight">
                  {issuedCopiesCount}
                </span>
                <span className="text-xs text-rose-600 font-medium">
                  on active loan
                </span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0 shadow-xs">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Student View Switcher Bar (My Borrowed Books vs Pending Requests vs Browse Catalog) */}
      {isAuthenticated && role === 'STUDENT' && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setStudentTab('borrowed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                studentTab === 'borrowed'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>My Borrowed Books ({myBorrowedBooks.length})</span>
            </button>

            {myPendingRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setStudentTab('pending')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  studentTab === 'pending'
                    ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Pending Requests</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold leading-none ${
                  studentTab === 'pending' ? 'bg-white text-amber-800' : 'bg-amber-500 text-white'
                }`}>
                  {myPendingRequests.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setStudentTab('catalog')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                studentTab === 'catalog'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Explore & Borrow Books ({displayedBooks.length})</span>
            </button>
          </div>

          <span className="text-xs text-slate-500 hidden sm:inline">
            {studentTab === 'borrowed'
              ? 'Return books and monitor overdue fines here'
              : studentTab === 'pending'
              ? 'Track requests awaiting librarian approval'
              : 'Browse library catalog and borrow books for yourself'}
          </span>
        </div>
      )}

      {/* Filter and Two-Field Search Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        {/* Top Line: Genre Tabs & View Mode Switcher */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          {/* Genre Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
            {availableGenres.map((genre) => (
              <button
                key={genre}
                onClick={() => handleGenreChange(genre)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  selectedGenre === genre
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {genre === 'ALL' ? 'All Genres' : genre.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {/* View Mode Toggle: Only applicable in Catalog browsing mode */}
          {(role !== 'STUDENT' || studentTab === 'catalog') && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0 self-start sm:self-auto text-xs overflow-x-auto w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setViewMode('copies')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg font-medium text-xs whitespace-nowrap transition ${
                  viewMode === 'copies'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Show each individual book copy as its own card"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>All Copies ({displayedBooks.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg font-medium text-xs whitespace-nowrap transition ${
                  viewMode === 'grouped'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Group multiple copies with the same book title together"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-600" />
                <span>Grouped Titles ({groupedBooks.length})</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Line: Two Separate Search Filter Inputs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
          {/* 1. Filter by Book Title */}
          <div className="relative flex-1 w-full">
            <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                role === 'STUDENT' && studentTab === 'borrowed'
                  ? 'Search your borrowed books by title...'
                  : 'Search by book title (e.g. 1984, Effective Java)...'
              }
              value={titleQuery}
              onChange={(e) => setTitleQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
              autoComplete="off"
            />
            {titleQuery && (
              <button
                type="button"
                onClick={() => setTitleQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                title="Clear title filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 2. Filter by Author Name */}
          <div className="relative flex-1 w-full">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                role === 'STUDENT' && studentTab === 'borrowed'
                  ? 'Search your borrowed books by author...'
                  : 'Search by author name (e.g. Joshua Bloch, George Orwell)...'
              }
              value={authorQuery}
              onChange={(e) => setAuthorQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition"
              autoComplete="off"
            />
            {authorQuery && (
              <button
                type="button"
                onClick={() => setAuthorQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                title="Clear author filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Refresh Button: Only spins when manually clicked by the user */}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading || isManualRefreshing}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl border border-slate-200 transition shrink-0 self-stretch md:self-auto flex items-center justify-center"
            title="Refresh Catalog"
          >
            <RefreshCw className={`w-4 h-4 ${isManualRefreshing ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Active Search Results Indicator */}
      {(titleQuery.trim() || authorQuery.trim()) && (
        <div className="flex items-center justify-between text-xs text-slate-600 bg-emerald-50/70 py-2.5 px-4 rounded-2xl border border-emerald-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Found{' '}
              <strong className="text-slate-900">
                {role === 'STUDENT' && studentTab === 'borrowed'
                  ? displayedBorrowedBooks.length
                  : displayedBooks.length}
              </strong>{' '}
              matching record(s):
            </span>
            {titleQuery.trim() && (
              <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-slate-700">
                Title: <strong className="text-emerald-700">&ldquo;{titleQuery}&rdquo;</strong>
              </span>
            )}
            {authorQuery.trim() && (
              <span className="inline-flex items-center gap-1 bg-white px-2 py-0.5 rounded-md border border-slate-200 text-slate-700">
                Author: <strong className="text-emerald-700">&ldquo;{authorQuery}&rdquo;</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClearFilters}
            className="text-xs text-emerald-700 hover:text-emerald-900 font-medium underline shrink-0"
          >
            Clear all filters
          </button>
        </div>
      )}

      {/* Grid of Books */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Loading catalog from library server...</p>
        </div>
      ) : isAuthenticated && role === 'STUDENT' && studentTab === 'borrowed' ? (
        /* STUDENT VIEW: ONLY THEIR BORROWED BOOKS WITH RETURN ACTION */
        displayedBorrowedBooks.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center max-w-lg mx-auto space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center">
              <BookmarkCheck className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-slate-800">No Borrowed Books Found</h4>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
              {titleQuery || authorQuery
                ? 'No borrowed books match your search query.'
                : 'You have not borrowed any books from the library yet. You have up to 3 borrowing slots available.'}
            </p>
            {titleQuery || authorQuery ? (
              <button
                onClick={handleClearFilters}
                className="text-xs font-semibold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition"
              >
                Clear Search Filter
              </button>
            ) : (
              <button
                onClick={() => setStudentTab('catalog')}
                className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm"
              >
                <BookOpen className="w-4 h-4" />
                Explore Available Library Books
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedBorrowedBooks.map((item) => {
              const key = item.book.name.trim().toLowerCase();
              const allCopiesForTitle = titleCopyMap.get(key) || [item.book];
              const copyIndex = allCopiesForTitle.findIndex((c) => c.id === item.book.id) + 1;
              const copyNumber = copyIndex > 0 ? copyIndex : 1;

              return (
                <StudentBorrowedBookCard
                  key={item.book.id}
                  book={item.book}
                  copyNumber={copyNumber}
                  issueDateStr={item.issueDateStr}
                  dueDateStr={item.dueDateStr}
                  daysPassed={item.daysPassed}
                  daysLeft={item.daysLeft}
                  daysOverdue={item.daysOverdue}
                  fine={item.fine}
                  isUnderFine={item.isUnderFine}
                  isReturnPending={item.isReturnPending}
                  onReturn={handleStudentReturn}
                />
              );
            })}
          </div>
        )
      ) : isAuthenticated && role === 'STUDENT' && studentTab === 'pending' ? (
        /* STUDENT PENDING REQUESTS VIEW */
        myPendingRequests.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center max-w-lg mx-auto space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center">
              <Clock className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-slate-800">No Pending Requests</h4>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
              You do not have any book requests currently awaiting admin approval.
            </p>
            <button
              onClick={() => setStudentTab('catalog')}
              className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition shadow-sm"
            >
              <BookOpen className="w-4 h-4" />
              Explore Books to Borrow
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {myPendingRequests.map((req) => {
              const isReturn = req.requestType === 'RETURN';
              return (
                <div
                  key={req.id}
                  className={`bg-white rounded-2xl border p-5 shadow-sm space-y-4 relative overflow-hidden ${
                    isReturn ? 'border-rose-200' : 'border-amber-200/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          isReturn
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isReturn ? 'Return Request' : 'Borrow Request'}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {req.bookGenre?.replace('_', ' ') || 'GENERAL'}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border animate-pulse ${
                        isReturn
                          ? 'text-rose-700 bg-rose-50 border-rose-200'
                          : 'text-amber-700 bg-amber-50 border-amber-200'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      Pending Approval
                    </span>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-900 text-base leading-snug line-clamp-2">
                      {req.bookName}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Author: <strong className="text-slate-700">{req.bookAuthor}</strong>
                    </p>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-xs text-slate-600 space-y-1 ${
                      isReturn ? 'bg-rose-50/60 border-rose-100' : 'bg-amber-50/60 border-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Requested On:</span>
                      <span className="font-medium text-slate-800">
                        {new Date(req.requestedAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    {(() => {
                      const countdown = formatRemainingApprovalTime(req.requestedAt, now);
                      const remainingMs = getRemainingApprovalMs(req.requestedAt, now);
                      const isUrgent = remainingMs > 0 && remainingMs < 60 * 60 * 1000;
                      if (!countdown) return null;
                      return (
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-amber-100/70">
                          <span className="text-slate-500">Auto-deletes in:</span>
                          <span
                            className={`font-mono font-bold ${
                              isUrgent ? 'text-rose-600' : 'text-amber-800'
                            }`}
                          >
                            {countdown}
                          </span>
                        </div>
                      );
                    })()}

                    {isReturn && req.fine !== undefined && req.fine > 0 && (
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-rose-100 text-rose-700 font-semibold">
                        <span>Overdue Fine:</span>
                        <span>₹{req.fine}</span>
                      </div>
                    )}

                    <p
                      className={`text-[11px] leading-snug pt-1 border-t ${
                        isReturn
                          ? 'border-rose-100 text-rose-900'
                          : 'border-amber-100 text-amber-900'
                      }`}
                    >
                      {isReturn
                        ? 'Awaiting librarian approval to accept this book return into the catalog.'
                        : 'Awaiting admin approval. The next free copy available in the library will be issued to you upon approval.'}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        borrowRequestStore.cancel(req.id);
                        showToast(
                          isReturn ? 'Return request cancelled' : 'Borrow request cancelled',
                          'info'
                        );
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
                    >
                      Cancel Request
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : displayedBooks.length === 0 ? (
        /* CATALOG VIEW: EMPTY STATE */
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center max-w-md mx-auto">
          <AlertCircle className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h4 className="text-base font-bold text-slate-800 mb-1">No Books Found</h4>
          <p className="text-xs text-slate-500 mb-4">
            {titleQuery || authorQuery
              ? 'No books match the specified title and author criteria. Try adjusting your search query.'
              : 'No matching library books found for your current filter criteria.'}
          </p>
          <button
            onClick={handleClearFilters}
            className="text-xs font-semibold px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        /* Grouped by Title View (Read-only for students; full controls for admin) */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {groupedBooks.map((group) => (
            <GroupedBookCard
              key={group.name}
              group={group}
              onRefresh={fetchBooks}
              onOpenIssueModal={onOpenIssueModal}
              onAddCopy={role === 'ADMIN' ? onAddCopy : undefined}
              onOpenCopiesModal={(g) => setSelectedGroupTitle(g.name)}
            />
          ))}
        </div>
      ) : (
        /* All Individual Copies View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {displayedBooks.map((book) => {
            const key = book.name.trim().toLowerCase();
            const allCopiesForTitle = titleCopyMap.get(key) || [book];
            const copyNumber = allCopiesForTitle.findIndex((c) => c.id === book.id) + 1;
            const totalCopies = allCopiesForTitle.length;
            const isTitleBorrowed = allCopiesForTitle.some(isBookBorrowedByMe);

            return (
              <BookCard
                key={book.id}
                book={book}
                copyNumber={copyNumber}
                totalCopies={totalCopies}
                isTitleBorrowedByMe={isTitleBorrowed}
                onRefresh={fetchBooks}
                onOpenIssueModal={onOpenIssueModal}
                onAddCopy={role === 'ADMIN' ? onAddCopy : undefined}
              />
            );
          })}
        </div>
      )}

      {/* Copies Detail Modal */}
      <CopiesModal
        group={activeGroup}
        isOpen={!!activeGroup}
        onClose={() => setSelectedGroupTitle(null)}
        onRefresh={fetchBooks}
        onOpenIssueModal={onOpenIssueModal}
        onAddCopy={role === 'ADMIN' ? onAddCopy : undefined}
      />
    </div>
  );
};
