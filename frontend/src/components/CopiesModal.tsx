import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Book, Student } from '../types';
import { BookGroup } from './GroupedBookCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { transactionService } from '../api/transactionService';
import { transactionStore } from '../api/transactionStore';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { studentService } from '../api/studentService';
import { bookService } from '../api/bookService';
import {
  X,
  User,
  Mail,
  Globe,
  Layers,
  ArrowDownRight,
  ArrowUpLeft,
  Loader2,
  CheckCircle2,
  Clock,
  Plus,
  ArrowLeft,
  Search,
  UserCheck,
  AlertTriangle,
  GraduationCap,
  Hash,
  Trash2,
} from 'lucide-react';

interface CopiesModalProps {
  group: BookGroup | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
  onOpenIssueModal?: (book: Book) => void;
  onAddCopy?: (book: Book) => void;
}

export const CopiesModal: React.FC<CopiesModalProps> = ({
  group,
  isOpen,
  onClose,
  onRefresh,
  onAddCopy,
}) => {
  const { isAuthenticated, studentId, role, studentProfile, username, openLoginModal } = useAuth();
  const { showToast } = useToast();
  const [loadingBookId, setLoadingBookId] = useState<number | null>(null);
  const [deletingBookId, setDeletingBookId] = useState<number | null>(null);
  const [deletingTitle, setDeletingTitle] = useState(false);
  const [copies, setCopies] = useState<Book[]>(() => group?.copies || []);

  // Inline Issuance State
  const [issuingCopy, setIssuingCopy] = useState<Book | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [targetStudentId, setTargetStudentId] = useState<string>('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isIssuing, setIsIssuing] = useState(false);

  useEffect(() => {
    if (group?.copies) {
      setCopies(group.copies);
    }
  }, [group?.copies]);

  const currentStudentId = studentId || studentProfile?.id;
  const effectiveStudentId =
    role === 'STUDENT'
      ? targetStudentId || (currentStudentId ? currentStudentId.toString() : '')
      : targetStudentId;

  // Load registered students & all books when entering the issue view
  useEffect(() => {
    if (!issuingCopy) return;

    if (role === 'STUDENT') {
      if (studentProfile) {
        setSelectedStudent(studentProfile);
      }
      if (currentStudentId) {
        setTargetStudentId(currentStudentId.toString());
      }
    }

    let isMounted = true;
    const loadData = async () => {
      try {
        setLoadingStudents(true);

        if (role === 'STUDENT') {
          const [selfStudent, bookList] = await Promise.all([
            studentService.getCurrentStudentDetails().catch(() => studentProfile),
            bookService.getAllBooks().catch(() => []),
          ]);

          if (isMounted) {
            setAllBooks(bookList);
            const resolved = selfStudent || studentProfile;
            if (resolved) {
              setStudents([resolved]);
              setSelectedStudent(resolved);
              const resolvedId = resolved.id || currentStudentId;
              if (resolvedId) {
                setTargetStudentId(resolvedId.toString());
              }
            } else if (currentStudentId) {
              setTargetStudentId(currentStudentId.toString());
            } else {
              setStudents([]);
              setSelectedStudent(null);
              setTargetStudentId('');
            }
          }
          return;
        }

        const [studentList, bookList] = await Promise.all([
          studentService.getAllStudents(),
          bookService.getAllBooks(),
        ]);

        if (isMounted) {
          setStudents(studentList);
          setAllBooks(bookList);

          if (studentId) {
            const current = studentList.find((s) => s.id === studentId);
            if (current) {
              setSelectedStudent(current);
              setTargetStudentId(current.id.toString());
            } else {
              setTargetStudentId(studentId.toString());
            }
          } else if (studentList.length > 0) {
            setSelectedStudent(studentList[0]);
            setTargetStudentId(studentList[0].id.toString());
          }
        }
      } catch (err) {
        console.warn('Failed to load students for issuance', err);
      } finally {
        if (isMounted) setLoadingStudents(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [issuingCopy, studentId, role, currentStudentId, studentProfile]);

  // Student filter for issue flow
  const filteredStudents = useMemo(() => {
    if (!students || !Array.isArray(students)) return [];
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase().trim();
    return students.filter(
      (s) =>
        (s.name && s.name.toLowerCase().includes(q)) ||
        (s.id && s.id.toString().includes(q)) ||
        (s.rollNumber && s.rollNumber.toLowerCase().includes(q)) ||
        (s.department && s.department.toLowerCase().includes(q))
    );
  }, [students, searchQuery]);

  // Calculate books currently held by selected student
  const studentIssuedBooks = useMemo(() => {
    const sId = parseInt(effectiveStudentId, 10);
    if (isNaN(sId) || sId <= 0) return [];
    return allBooks.filter((b) => b.student?.id === sId && !b.isAvailable);
  }, [allBooks, effectiveStudentId]);

  // Single copy per title check (must stay above early return to satisfy Rules of Hooks)
  const alreadyHasThisTitle = useMemo(() => {
    if (!group || !effectiveStudentId) return false;
    const targetTitle = group.name.trim().toLowerCase();
    return studentIssuedBooks.some(
      (b) => b.name && b.name.trim().toLowerCase() === targetTitle
    );
  }, [studentIssuedBooks, group, effectiveStudentId]);

  if (!isOpen || !group) return null;

  const totalCopies = copies.length;
  const availableCopies = copies.filter((b) => b.isAvailable).length;
  const issuedCopies = totalCopies - availableCopies;
  const firstAvailableCopy = copies.find((b) => b.isAvailable);
  const myBorrowedCopy = copies.find(
    (c) =>
      !c.isAvailable &&
      ((studentId && c.student?.id === studentId) ||
        (studentProfile?.rollNumber &&
          c.student?.rollNumber?.toLowerCase() === studentProfile.rollNumber.toLowerCase()))
  );
  const myPendingRequest =
    role === 'STUDENT' && group && currentStudentId
      ? borrowRequestStore.getPendingForBookTitleAndStudent(group.name, currentStudentId)
      : undefined;

  const myPendingReturn =
    role === 'STUDENT' && myBorrowedCopy && currentStudentId
      ? borrowRequestStore.getPendingReturnForBookAndStudent(myBorrowedCopy.id, currentStudentId)
      : undefined;

  const issuingCopyIndex = issuingCopy ? copies.findIndex((c) => c.id === issuingCopy.id) + 1 : 1;

  const handleClose = () => {
    setIssuingCopy(null);
    setSearchQuery('');
    onClose();
  };

  const handleDeleteCopy = async (copy: Book, copyIndex: number) => {
    if (role !== 'ADMIN') return;
    if (!copy.isAvailable || copy.student) {
      showToast('Return this copy before deleting it.', 'error', 'Copy Currently Issued');
      return;
    }
    if (!window.confirm(`Delete Copy #${copyIndex} (ID #${copy.id}) of "${copy.name}"?`)) {
      return;
    }
    try {
      setDeletingBookId(copy.id);
      await bookService.deleteBook(copy.id);
      const remaining = copies.filter((c) => c.id !== copy.id);
      setCopies(remaining);
      showToast(`Deleted Copy #${copyIndex} of "${copy.name}".`, 'success');
      await onRefresh();
      if (remaining.length === 0) {
        handleClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete copy';
      showToast(msg, 'error', 'Delete Failed');
    } finally {
      setDeletingBookId(null);
    }
  };

  const handleDeleteAllCopies = async () => {
    if (role !== 'ADMIN' || !group) return;
    if (issuedCopies > 0) {
      showToast(
        `Cannot delete "${group.name}" while ${issuedCopies} copy/copies are currently issued.`,
        'error',
        'Copies Currently Issued'
      );
      return;
    }
    if (
      !window.confirm(
        `Delete ALL ${copies.length} copies of "${group.name}" permanently from the database?`
      )
    ) {
      return;
    }
    try {
      setDeletingTitle(true);
      const res = await bookService.deleteBooksByTitle(group.name);
      showToast(`Deleted ${res.deletedCount} copy/copies of "${group.name}".`, 'success');
      await onRefresh();
      handleClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete book title';
      showToast(msg, 'error', 'Delete Failed');
    } finally {
      setDeletingTitle(false);
    }
  };

  const handleQuickReturn = async (book: Book) => {
    if (!isAuthenticated || role === 'GUEST') {
      showToast('You must be logged in with user credentials to return books.', 'error');
      return;
    }
    if (role === 'STUDENT') {
      const sId = currentStudentId || studentId || book.student?.id;
      if (!sId) {
        showToast('Could not resolve your student profile', 'error');
        return;
      }
      const existing = borrowRequestStore.getPendingReturnForBookAndStudent(book.id, sId);
      if (existing) {
        showToast('You already submitted a return request for this book. Awaiting admin approval.', 'info');
        return;
      }

      const studentObj = {
        id: sId,
        name: studentProfile?.name || username || `Student #${sId}`,
        email: studentProfile?.email || '',
        rollNumber: studentProfile?.rollNumber || '',
      };

      borrowRequestStore.createReturn(book, studentObj, 0);
      const returnCopyIndex = copies.findIndex((c) => c.id === book.id) + 1;
      const copyNum = returnCopyIndex > 0 ? returnCopyIndex : 1;
      showToast(
        `Return request submitted for Copy #${copyNum} ("${book.name}")! Waiting for Admin approval.`,
        'info',
        'Return Request Submitted'
      );
      await onRefresh();
      return;
    }

    let targetStudentId = book.student?.id;
    if (!targetStudentId) {
      const input = prompt('Enter Student ID returning this book:');
      if (!input) return;
      targetStudentId = parseInt(input, 10);
      if (isNaN(targetStudentId)) {
        showToast('Invalid student ID entered', 'error');
        return;
      }
    }

    try {
      setLoadingBookId(book.id);
      const returnTxnId = await transactionService.returnBook(targetStudentId, book.id);

      transactionStore.record(
        'RETURN',
        returnTxnId || `txn-return-${Date.now()}`,
        book.student || { id: targetStudentId, name: `Student #${targetStudentId}` },
        book
      );

      // Immediately optimistically update the copy in the open modal
      setCopies((prev) =>
        prev.map((c) =>
          c.id === book.id
            ? { ...c, isAvailable: true, student: null }
            : c
        )
      );

      const returnCopyIndex = copies.findIndex((c) => c.id === book.id) + 1;
      const copyNum = returnCopyIndex > 0 ? returnCopyIndex : 1;
      showToast(`Copy #${copyNum} of "${book.name}" returned successfully!`, 'success');
      await onRefresh();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to return book';
      showToast(errorMsg, 'error', 'Return Failed');
    } finally {
      setLoadingBookId(null);
    }
  };

  const isLimitReached = studentIssuedBooks.length >= 3;

  const borrowerDisplayName = selectedStudent
    ? selectedStudent.name
    : effectiveStudentId
    ? `Student #${effectiveStudentId}`
    : 'This user';

  const handleIdChange = (idVal: string) => {
    setTargetStudentId(idVal);
    const parsedId = parseInt(idVal, 10);
    if (!isNaN(parsedId)) {
      const match = students.find((s) => s.id === parsedId);
      setSelectedStudent(match || null);
    } else {
      setSelectedStudent(null);
    }
  };

  const handleSelectStudent = (s: Student) => {
    setSelectedStudent(s);
    setTargetStudentId(s.id.toString());
    setSearchQuery('');
  };

  const handleConfirmIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issuingCopy) return;

    if (!isAuthenticated || role === 'GUEST') {
      showToast('You must be logged in with user credentials to issue books.', 'error');
      return;
    }

    const sId = parseInt(effectiveStudentId, 10);
    if (isNaN(sId) || sId <= 0) {
      showToast('Please enter or select a valid Student ID.', 'error');
      return;
    }

    if (isLimitReached) {
      showToast(
        `${borrowerDisplayName} has already issued books more than permitted and he/she will not be allowed to issue books unless the permissible limit is met.`,
        'error',
        'Borrowing Limit Exceeded'
      );
      return;
    }

    if (alreadyHasThisTitle) {
      showToast(
        `${borrowerDisplayName} already has an active copy of "${group.name}" issued. Borrowing more than one copy of the same title is not allowed.`,
        'error',
        'Duplicate Title Not Allowed'
      );
      return;
    }

    if (role === 'STUDENT') {
      const existingReq = borrowRequestStore.getPendingForBookTitleAndStudent(group.name, sId);
      if (existingReq) {
        showToast(
          `You already have a pending borrow request for "${group.name}". Please wait for Admin approval.`,
          'info',
          'Request Already Pending'
        );
        return;
      }

      try {
        setIsIssuing(true);
        const assignedStudent = selectedStudent || {
          id: sId,
          name: borrowerDisplayName,
          rollNumber: studentProfile?.rollNumber || `CS-${sId}`,
          department: studentProfile?.department || 'General',
        };

        borrowRequestStore.create(issuingCopy, assignedStudent);

        showToast(
          `Borrow request submitted for "${group.name}"! Waiting for Admin approval. The next free copy available in the library will be issued to you upon approval.`,
          'success',
          'Request Submitted'
        );

        setIssuingCopy(null);
        await onRefresh();
        return;
      } catch (err: unknown) {
        showToast('Failed to submit borrow request', 'error');
        return;
      } finally {
        setIsIssuing(false);
      }
    }

    try {
      setIsIssuing(true);
      const txnId = await transactionService.issueBook(sId, issuingCopy.id);

      const assignedStudent = selectedStudent || {
        id: sId,
        name: borrowerDisplayName,
      };

      transactionStore.record(
        'ISSUE',
        txnId || `txn-issue-${Date.now()}`,
        assignedStudent,
        issuingCopy
      );

      // Immediately optimistically update copy status in the open modal
      setCopies((prev) =>
        prev.map((c) =>
          c.id === issuingCopy.id
            ? {
                ...c,
                isAvailable: false,
                student: assignedStudent as any,
              }
            : c
        )
      );

      showToast(
        `Copy #${issuingCopyIndex} of "${group.name}" issued successfully to ${borrowerDisplayName}!`,
        'success'
      );

      setIssuingCopy(null);
      await onRefresh();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : '';
      if (
        errorMsg.includes('500') ||
        errorMsg.toLowerCase().includes('more than permitted') ||
        errorMsg.toLowerCase().includes('max allowed') ||
        errorMsg.toLowerCase().includes('limit') ||
        isLimitReached
      ) {
        showToast(
          `${borrowerDisplayName} has already issued books more than permitted and he/she will not be allowed to issue books unless the permissible limit is met.`,
          'error',
          'Borrowing Limit Exceeded'
        );
      } else {
        showToast(errorMsg || 'Failed to issue book', 'error', 'Issue Failed');
      }
    } finally {
      setIsIssuing(false);
    }
  };

  const getGenreColor = (genre: string) => {
    const g = (genre || '').toUpperCase();
    if (g.includes('SCIENCE') || g.includes('TECH')) return 'bg-blue-50 text-blue-700 border-blue-200';
    if (g.includes('FICT') && !g.includes('NON')) return 'bg-purple-50 text-purple-700 border-purple-200';
    if (g.includes('NON') || g.includes('HIST')) return 'bg-amber-50 text-amber-700 border-amber-200';
    if (g.includes('FANT') || g.includes('MYTH')) return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (g.includes('MYST') || g.includes('THRILL') || g.includes('CRIME')) return 'bg-rose-50 text-rose-700 border-rose-200';
    if (g.includes('BIO') || g.includes('MED')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (g.includes('MATH') || g.includes('DATA')) return 'bg-cyan-50 text-cyan-700 border-cyan-200';
    if (g.includes('PHIL') || g.includes('POET') || g.includes('LIT')) return 'bg-teal-50 text-teal-700 border-teal-200';
    return 'bg-violet-50 text-violet-700 border-violet-200';
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto scrollbar-none">
        {/* VIEW 1: INLINE ISSUING WORKFLOW ON THIS POPUP */}
        {issuingCopy ? (
          <div>
            {/* Header with Back button */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIssuingCopy(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                  title="Back to copies list"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {role === 'STUDENT' ? 'Request to Borrow Book' : `Issue Copy #${issuingCopyIndex}`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    "{group.name}" • {role === 'STUDENT' ? 'Submit request for Admin approval' : 'Assign to a registered student'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Book Copy Summary Card */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 mb-5 text-xs flex items-center justify-between gap-3">
              <div>
                <span className="font-bold text-slate-800 text-sm block">
                  {group.name}
                </span>
                <span className="text-slate-500 text-[11px]">
                  Author: {group.author?.name || 'Unknown'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getGenreColor(
                    group.genre
                  )}`}
                >
                  {(group.genre || 'OTHER').replace('_', ' ')}
                </span>
                {role === 'ADMIN' && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Copy #{issuingCopyIndex}
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleConfirmIssue} className="space-y-4">
              {/* Borrower Selection: ADMIN can pick any student, STUDENT is strictly locked to themselves */}
              {role === 'STUDENT' ? (
                <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                      Borrower Account (You)
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                      Self-Service Borrowing
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-md">
                      {(selectedStudent?.name || studentProfile?.name || 'S').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">
                        {selectedStudent?.name || studentProfile?.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span>ID: #{currentStudentId}</span>
                        <span>•</span>
                        <span>Roll: {selectedStudent?.rollNumber || studentProfile?.rollNumber || 'N/A'}</span>
                        {selectedStudent?.department && (
                          <>
                            <span>•</span>
                            <span className="text-blue-700">{selectedStudent.department}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-blue-200/60 flex items-center justify-between text-xs text-slate-600">
                    <span>Books currently borrowed by you:</span>
                    <span className={`font-bold ${studentIssuedBooks.length >= 3 ? 'text-rose-600' : 'text-slate-900'}`}>
                      {studentIssuedBooks.length} / 3 books
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  {/* Target Student ID input */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Student ID <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="Enter Student ID (e.g. 1)"
                        value={targetStudentId}
                        onChange={(e) => handleIdChange(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Student Quick Search & Selection */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Or Select Registered Student
                    </label>
                    <div className="relative mb-2">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search by student name, roll, ID..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>

                    {loadingStudents ? (
                      <div className="flex items-center justify-center p-3 text-xs text-slate-400 gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                        <span>Loading registered students...</span>
                      </div>
                    ) : (
                      <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                        {filteredStudents.length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-400">
                            No students found matching "{searchQuery}"
                          </div>
                        ) : (
                          filteredStudents.map((s) => {
                            const isSelected = selectedStudent?.id === s.id;
                            return (
                              <button
                                type="button"
                                key={s.id}
                                onClick={() => handleSelectStudent(s)}
                                className={`w-full text-left p-2.5 flex items-center justify-between text-xs transition ${
                                  isSelected
                                    ? 'bg-emerald-50 text-emerald-900 font-medium'
                                    : 'hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <div className="min-w-0 pr-2">
                                  <span className="font-semibold block truncate">
                                    {s.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 truncate block">
                                    Roll: {s.rollNumber || 'N/A'} • Dept: {s.department}
                                  </span>
                                </div>
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                                  ID #{s.id}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Selected Student Confirmation Card (ADMIN only to avoid duplicate card for student) */}
              {role === 'ADMIN' && selectedStudent && (
                <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/60 text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                      <UserCheck className="w-4 h-4 text-emerald-600" />
                      <span>{selectedStudent.name} (ID: #{selectedStudent.id})</span>
                    </div>
                    <span className="text-[10px] text-emerald-700 font-semibold px-2 py-0.5 rounded-full bg-emerald-100/60">
                      Active Member
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                      {selectedStudent.department}
                    </span>
                    <span>•</span>
                    <span>Roll: {selectedStudent.rollNumber}</span>
                  </div>

                  {/* Borrowing Limit Indicator */}
                  <div className="mt-2.5 pt-2 border-t border-emerald-200/50 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">
                      Currently Borrowed:
                    </span>
                    <span
                      className={`font-bold ${
                        isLimitReached ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {studentIssuedBooks.length} / 3 Books
                    </span>
                  </div>
                </div>
              )}

              {/* Limit Exceeded Warning */}
              {isLimitReached && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] leading-relaxed">
                    <strong>Borrowing Limit Reached:</strong> {borrowerDisplayName} has
                    already issued 3 books. They cannot borrow more until a book is
                    returned.
                  </div>
                </div>
              )}

              {/* Duplicate Title Restriction Warning */}
              {alreadyHasThisTitle && !isLimitReached && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] leading-relaxed">
                    <strong>Duplicate Title Restriction:</strong> {borrowerDisplayName} already has an active copy of "{group.name}" currently issued. A borrower cannot borrow more than one copy of the same book title.
                  </div>
                </div>
              )}

              {/* Admin Approval Notice for Student */}
              {role === 'STUDENT' && (
                <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-xs text-amber-900 leading-snug flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Admin Approval Required:</strong> Your request will be sent to the library admin for approval. When the admin approves your request, the next free copy available in the library will automatically be issued to your account.
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIssuingCopy(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isIssuing || isLimitReached || alreadyHasThisTitle || !effectiveStudentId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-sm shadow-emerald-600/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isIssuing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {isLimitReached
                    ? 'Limit Exceeded (3/3 Books)'
                    : alreadyHasThisTitle
                    ? 'Already Borrowed (1 Copy Limit)'
                    : role === 'STUDENT'
                    ? 'Submit Borrow Request'
                    : 'Confirm Issuance'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* VIEW 2: NORMAL PHYSICAL COPIES LISTING */
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">{group.name}</h3>
                  <p className="text-xs text-slate-500">
                    {totalCopies} {totalCopies === 1 ? 'copy' : 'copies'} in library
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Book Info Summary */}
            <div className="space-y-3 mb-5">
              {/* Badges Row */}
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-[11px] font-semibold tracking-wide uppercase px-2.5 py-0.5 rounded-full border ${getGenreColor(
                    group.genre
                  )}`}
                >
                  {(group.genre || 'OTHER').replace('_', ' ')}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    totalCopies > 1
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  {totalCopies} {totalCopies === 1 ? 'Copy' : 'Copies'}
                </span>
                {availableCopies > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {availableCopies} Available
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    All Issued
                  </span>
                )}
              </div>

              {/* Author Details */}
              <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-800 truncate">
                    {group.author?.name || 'Unknown Author'}
                  </span>
                </div>
                {group.author?.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-500 truncate">{group.author.email}</span>
                  </div>
                )}
                {group.author?.country && (
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-500 truncate">{group.author.country}</span>
                  </div>
                )}
              </div>

              {/* Inventory Summary Bar */}
              <div className="flex items-center justify-between text-xs py-2 px-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-500 text-[11px]">Inventory Breakdown:</span>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="text-emerald-700">{availableCopies} Free</span>
                  <span>•</span>
                  <span className="text-rose-700">{issuedCopies} Borrowed</span>
                </div>
              </div>
            </div>

            {/* Copies View: Student sees clean availability & self-actions; Admin sees physical copy breakdown */}
            {role === 'STUDENT' ? (
              <div className="space-y-3 mb-5">
                {myPendingRequest ? (
                  /* 1. STUDENT WAITING FOR ADMIN APPROVAL */
                  <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-amber-900 text-sm">
                          Borrow Request Pending Approval
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 animate-pulse">
                          <Clock className="w-3 h-3 text-amber-600" />
                          Awaiting Admin
                        </span>
                      </div>
                      <p className="text-slate-600 text-xs">
                        Your request has been submitted to the admin for approval. You will receive the book once approved.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        borrowRequestStore.cancel(myPendingRequest.id);
                        showToast('Borrow request cancelled', 'info');
                        onRefresh();
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-xl border border-slate-200 transition shadow-sm shrink-0"
                    >
                      Cancel Request
                    </button>
                  </div>
                ) : myBorrowedCopy ? (
                  /* 2. BOOK HAS BEEN APPROVED & CURRENTLY BORROWED BY STUDENT */
                  <div
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
                      myPendingReturn
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-blue-200 bg-blue-50/70'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`font-bold text-sm ${
                            myPendingReturn ? 'text-amber-900' : 'text-blue-900'
                          }`}
                        >
                          Currently Borrowed by You
                        </span>
                        {myPendingReturn ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 animate-pulse">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Return Pending Approval
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-200">
                            Active Loan
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 text-xs">
                        {myPendingReturn
                          ? 'Your return request has been submitted to library admin and is awaiting approval.'
                          : 'You have borrowed this book. You can return it whenever you are finished.'}
                      </p>
                    </div>

                    {myPendingReturn ? (
                      <span className="px-3.5 py-2 text-xs font-semibold bg-amber-100 text-amber-800 rounded-xl border border-amber-200 shrink-0 inline-flex items-center gap-1.5 cursor-not-allowed">
                        <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                        Return Requested
                      </span>
                    ) : (
                      <button
                        onClick={() => handleQuickReturn(myBorrowedCopy)}
                        disabled={loadingBookId === myBorrowedCopy.id}
                        className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition shadow-sm disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5"
                      >
                        {loadingBookId === myBorrowedCopy.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowUpLeft className="w-3.5 h-3.5" />
                        )}
                        Return Book
                      </button>
                    )}
                  </div>
                ) : availableCopies > 0 ? (
                  /* 3. AVAILABLE FOR STUDENT TO REQUEST BORROW */
                  <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-emerald-950 text-sm">
                          Available to Borrow
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          {availableCopies} {availableCopies === 1 ? 'Copy' : 'Copies'} Ready
                        </span>
                      </div>
                      <p className="text-slate-600 text-xs">
                        Request to borrow a copy of this book from the library.
                      </p>
                    </div>
                    {firstAvailableCopy && (
                      <button
                        onClick={() => setIssuingCopy(firstAvailableCopy)}
                        className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-sm shadow-emerald-600/20 shrink-0 inline-flex items-center gap-1.5"
                      >
                        <ArrowDownRight className="w-3.5 h-3.5" />
                        Issue Next Free Book
                      </button>
                    )}
                  </div>
                ) : (
                  /* 4. ALL COPIES BORROWED BY OTHER USERS */
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-700">
                      All copies are currently borrowed
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Please check back later when another student returns their copy.
                    </p>
                  </div>
                )}
              </div>
            ) : role === 'ADMIN' ? (
              /* Physical Copies List for ADMIN */
              <div className="space-y-2 mb-5">
                <div className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  Physical Copies ({totalCopies}):
                </div>
                {copies.map((copy, index) => {
                  const isLoading = loadingBookId === copy.id;
                  return (
                    <div
                      key={copy.id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3 text-xs hover:bg-slate-50 transition"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-800 text-xs">
                            Copy #{index + 1}
                          </span>
                          {copy.isAvailable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                              Available
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                              <Clock className="w-2.5 h-2.5 text-rose-600" />
                              Issued
                            </span>
                          )}
                        </div>
                        {!copy.isAvailable && copy.student && (
                          <div className="text-[11px] text-slate-500 truncate">
                            Borrower: <strong className="text-slate-700">{copy.student.name}</strong> (#{copy.student.id})
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {copy.isAvailable ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteCopy(copy, index + 1)}
                              disabled={deletingBookId === copy.id}
                              title={`Delete Copy #${index + 1} (ID #${copy.id})`}
                              className="p-1.5 rounded-lg border border-slate-200 hover:border-rose-300 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 transition disabled:opacity-50"
                            >
                              {deletingBookId === copy.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              )}
                            </button>
                            <button
                              onClick={() => setIssuingCopy(copy)}
                              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-sm"
                            >
                              Issue
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleQuickReturn(copy)}
                            disabled={isLoading}
                            className="px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition shadow-sm disabled:opacity-50"
                          >
                            {isLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Return'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* GUEST / VIEW-ONLY: Clean summary showing how many copies are available (no endless individual cards or scrollbars) */
              <div className="space-y-4 mb-5">
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <span className="font-bold text-slate-800 text-sm block">
                      Catalog Preview
                    </span>
                    <p className="text-slate-500 text-xs">
                      Sign in with your student or admin credentials to borrow, request, or return books.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openLoginModal}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm hover:shadow transition shrink-0 active:scale-95 flex items-center gap-1.5 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    Sign in to Borrow
                  </button>
                </div>

                {/* Clean Availability Summary Widget */}
                <div className="p-4 rounded-2xl border border-emerald-200/90 bg-emerald-50/70 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-950 text-sm">
                        Copies Availability
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        {availableCopies} of {totalCopies} Available
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {availableCopies > 0
                        ? `${availableCopies} physical ${availableCopies === 1 ? 'copy is' : 'copies are'} ready on the shelf to be issued.`
                        : 'All copies are currently borrowed by members.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100 flex-wrap">
              {role === 'ADMIN' && copies.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllCopies}
                  disabled={deletingTitle || issuedCopies > 0}
                  title={
                    issuedCopies > 0
                      ? 'Return all issued copies before deleting this title'
                      : `Delete all ${copies.length} copies of "${group.name}"`
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 hover:border-rose-300 bg-rose-50/70 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition disabled:opacity-40 disabled:cursor-not-allowed mr-auto"
                >
                  {deletingTitle ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  Delete All Copies
                </button>
              )}

              {role === 'ADMIN' && onAddCopy && (
                <button
                  type="button"
                  onClick={() => onAddCopy(copies[0] || group.copies[0])}
                  title={`Add another copy of "${group.name}"`}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:border-indigo-300 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 font-semibold text-xs transition"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-600" />
                  Add Copy
                </button>
              )}

              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
              >
                Close
              </button>

              {firstAvailableCopy && role === 'ADMIN' && (
                <button
                  onClick={() => setIssuingCopy(firstAvailableCopy)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-sm shadow-emerald-600/20"
                >
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  Issue Next Free Copy
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
