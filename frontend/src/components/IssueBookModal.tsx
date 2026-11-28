import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Book, Student } from '../types';
import { transactionService } from '../api/transactionService';
import { studentService } from '../api/studentService';
import { bookService } from '../api/bookService';
import { transactionStore } from '../api/transactionStore';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { 
  X, 
  ArrowDownRight, 
  Loader2, 
  Info, 
  Search, 
  UserCheck, 
  User, 
  Hash, 
  GraduationCap,
  AlertTriangle,
  Layers,
  Clock
} from 'lucide-react';

interface IssueBookModalProps {
  book: Book | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const IssueBookModal: React.FC<IssueBookModalProps> = ({
  book,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { isAuthenticated, studentId, role, studentProfile, username } = useAuth();
  const { showToast } = useToast();

  const [students, setStudents] = useState<Student[]>([]);
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [targetStudentId, setTargetStudentId] = useState<string>('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(false);

  const currentStudentId = studentId || studentProfile?.id;

  // Fetch all registered students and all books when modal opens
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const loadData = async () => {
      try {
        setLoadingStudents(true);
        const [studentList, bookList] = await Promise.all([
          studentService.getAllStudents(),
          bookService.getAllBooks(),
        ]);

        if (isMounted) {
          setStudents(studentList);
          setAllBooks(bookList);

          // If student, lock strictly to logged in student
          if (role === 'STUDENT') {
            // First try matching by currentStudentId
            let selfStudent: Student | null = null;
            if (currentStudentId) {
              selfStudent = studentList.find((s) => s.id === currentStudentId) || null;
            }
            // If not found by ID, match by logged in username
            if (!selfStudent && username) {
              const uLower = username.toLowerCase();
              selfStudent =
                studentList.find(
                  (s) =>
                    (s.email && s.email.toLowerCase().includes(uLower)) ||
                    (s.rollNumber && s.rollNumber.toLowerCase() === uLower) ||
                    (s.name && s.name.toLowerCase() === uLower)
                ) || null;
            }
            // Fall back to studentProfile
            if (!selfStudent) {
              selfStudent = studentProfile;
            }

            if (selfStudent) {
              setSelectedStudent(selfStudent);
              setTargetStudentId(selfStudent.id ? selfStudent.id.toString() : '');
            } else {
              // Strictly do NOT default to other students (e.g. Alice / studentList[0])
              setSelectedStudent(null);
              setTargetStudentId('');
            }
          } else if (studentId) {
            const current = studentList.find((s) => s.id === studentId);
            if (current) {
              setSelectedStudent(current);
              setTargetStudentId(current.id.toString());
            } else {
              setTargetStudentId(studentId.toString());
            }
          } else if (studentList.length > 0) {
            // Default to first student for easy one-click testing in Admin mode only
            setSelectedStudent(studentList[0]);
            setTargetStudentId(studentList[0].id.toString());
          }
        }
      } catch (err) {
        console.warn('Could not fetch data for book issuance', err);
      } finally {
        if (isMounted) setLoadingStudents(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [isOpen, studentId, role, currentStudentId, studentProfile]);

  // Synchronize targetStudentId input with selectedStudent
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

  const handleSelectStudent = (student: Student) => {
    setSelectedStudent(student);
    setTargetStudentId(student.id.toString());
    setSearchQuery('');
  };

  // Filter students by Name, ID, or Roll Number
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase().trim();
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toString().includes(q) ||
        (s.rollNumber && s.rollNumber.toLowerCase().includes(q)) ||
        (s.department && s.department.toLowerCase().includes(q))
    );
  }, [students, searchQuery]);

  // Calculate books currently held by the selected borrower
  const studentIssuedBooks = useMemo(() => {
    const sId = parseInt(targetStudentId, 10);
    if (isNaN(sId) || sId <= 0) return [];
    return allBooks.filter((b) => b.student?.id === sId && !b.isAvailable);
  }, [allBooks, targetStudentId]);

  // Multiple copies detection for the book being issued
  const bookCopies = useMemo(() => {
    if (!book) return [];
    return allBooks.filter((b) => b.name.trim().toLowerCase() === book.name.trim().toLowerCase());
  }, [allBooks, book]);

  const copyIndex = bookCopies.findIndex((b) => b.id === book?.id) + 1;
  const totalCopies = bookCopies.length;

  // Maximum allowed books limit check (3 books)
  const isLimitReached = studentIssuedBooks.length >= 3;

  // Single copy per title check
  const alreadyHasThisTitle = useMemo(() => {
    if (!book || !targetStudentId) return false;
    const targetTitle = book.name.trim().toLowerCase();
    return studentIssuedBooks.some(
      (b) => b.name && b.name.trim().toLowerCase() === targetTitle
    );
  }, [studentIssuedBooks, book, targetStudentId]);

  const borrowerDisplayName = selectedStudent
    ? selectedStudent.name
    : targetStudentId
    ? `Student #${targetStudentId}`
    : 'This user';

  if (!isOpen || !book || !isAuthenticated || role === 'GUEST') return null;

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();

    const sId = parseInt(targetStudentId, 10);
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
        `${borrowerDisplayName} already has an active copy of "${book.name}" issued. Borrowing more than one copy of the same title is not allowed.`,
        'error',
        'Duplicate Title Not Allowed'
      );
      return;
    }

    if (role === 'STUDENT') {
      const existingReq = borrowRequestStore.getPendingForBookTitleAndStudent(book.name, sId);
      if (existingReq) {
        showToast(
          `You already have a pending borrow request for "${book.name}". Please wait for Admin approval.`,
          'info',
          'Request Already Pending'
        );
        return;
      }

      try {
        setLoading(true);
        const assignedStudent = selectedStudent || {
          id: sId,
          name: borrowerDisplayName,
          rollNumber: studentProfile?.rollNumber || `CS-${sId}`,
          department: studentProfile?.department || 'General',
        };

        borrowRequestStore.create(book, assignedStudent);

        showToast(
          `Borrow request submitted for "${book.name}"! Waiting for Admin approval. The next free copy available in the library will be issued to you upon approval.`,
          'success',
          'Request Submitted'
        );

        onSuccess();
        onClose();
        return;
      } catch (err: unknown) {
        showToast('Failed to submit borrow request', 'error');
        return;
      } finally {
        setLoading(false);
      }
    }

    try {
      setLoading(true);
      const txnId = await transactionService.issueBook(sId, book.id);

      // Record transaction for immediate audit tracking
      transactionStore.record(
        'ISSUE',
        txnId || `txn-issue-${Date.now()}`,
        selectedStudent || { id: sId, name: borrowerDisplayName },
        book
      );

      showToast(
        `Book "${book.name}" issued successfully to ${borrowerDisplayName} (ID: #${sId}${txnId ? `, Txn: ${txnId}` : ''})!`,
        'success'
      );
      onSuccess();
      onClose();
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
      } else if (errorMsg.toLowerCase().includes('not available')) {
        showToast(
          'This book is currently unavailable for issuance.',
          'error',
          'Book Unavailable'
        );
      } else {
        showToast(
          errorMsg || 'Failed to issue book. Please check student details.',
          'error',
          'Issue Failed'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-sm">
              <ArrowDownRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {role === 'STUDENT' ? 'Request to Borrow Book' : 'Issue Book'}
              </h3>
              <p className="text-xs text-slate-500">
                {role === 'STUDENT'
                  ? 'Submit borrowing request for Admin approval'
                  : 'Lend this book to a registered student'}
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

        <form onSubmit={handleIssue} className="space-y-4">
          {/* Selected Book Summary */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                {role === 'STUDENT' ? 'Selected Book' : 'Book to Issue'}
              </span>
              {role === 'ADMIN' && totalCopies > 1 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Layers className="w-3 h-3" />
                  Copy {copyIndex > 0 ? copyIndex : 1} of {totalCopies}
                </span>
              )}
            </div>
            <div className="font-bold text-slate-900 text-sm leading-snug">{book.name}</div>
            <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
              {role === 'ADMIN' && (
                <>
                  <span className="font-mono text-[10px] font-semibold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                    Book ID: #{book.id}
                  </span>
                  <span>•</span>
                </>
              )}
              <span>Author: <strong className="text-slate-700">{book.author?.name || 'Unknown'}</strong></span>
              <span>•</span>
              <span>Genre: <strong className="text-slate-700">{book.genre}</strong></span>
            </div>

            {role === 'ADMIN' && totalCopies > 1 && (
              <div className="text-[11px] text-indigo-800 bg-indigo-50/70 rounded-xl px-2.5 py-1.5 border border-indigo-100 flex items-center justify-between">
                <span>Total Copies in Library: <strong>{totalCopies}</strong></span>
                <span className="font-medium text-indigo-900">
                  {bookCopies.filter((b) => b.isAvailable).length} Available • {bookCopies.filter((b) => !b.isAvailable).length} Issued
                </span>
              </div>
            )}
          </div>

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
                  {(selectedStudent?.name || studentProfile?.name || username || 'S').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    {selectedStudent?.name || studentProfile?.name || username}
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span>ID: #{selectedStudent?.id || currentStudentId || '-'}</span>
                    <span>•</span>
                    <span>Roll: {selectedStudent?.rollNumber || studentProfile?.rollNumber || 'N/A'}</span>
                    {(selectedStudent?.department || studentProfile?.department) && (
                      <>
                        <span>•</span>
                        <span className="text-blue-700">
                          {selectedStudent?.department || studentProfile?.department}
                        </span>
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
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Choose Borrower (By Student Name or ID) <span className="text-rose-500">*</span>
                </label>
                {loadingStudents && (
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Loading students...
                  </span>
                )}
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student name, ID, or roll number..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              {/* Dropdown list of students showing Name & ID */}
              {students.length > 0 && (
                <div>
                  <select
                    value={selectedStudent?.id || ''}
                    onChange={(e) => {
                      const id = parseInt(e.target.value, 10);
                      const match = students.find((s) => s.id === id);
                      if (match) {
                        handleSelectStudent(match);
                      } else {
                        setSelectedStudent(null);
                        setTargetStudentId('');
                      }
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white"
                  >
                    <option value="">-- Select Registered Student --</option>
                    {filteredStudents.map((s) => {
                      const heldCount = allBooks.filter((b) => b.student?.id === s.id && !b.isAvailable).length;
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name} — Student ID: #{s.id} (Roll: {s.rollNumber})
                          {heldCount >= 3 ? ' [Limit Reached: 3/3 Books]' : heldCount > 0 ? ` [${heldCount}/3 Books]` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Quick Student Suggestions if search query active */}
              {searchQuery.trim() && filteredStudents.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1 p-1 bg-slate-50 rounded-xl border border-slate-200">
                  {filteredStudents.map((s) => {
                    const heldCount = allBooks.filter((b) => b.student?.id === s.id && !b.isAvailable).length;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectStudent(s)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 hover:text-emerald-900 transition flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-semibold text-slate-800">{s.name}</span>
                          {heldCount >= 3 && (
                            <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">
                              Limit Reached
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-emerald-100/70 text-emerald-800 font-bold">
                          ID: #{s.id}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Direct Student ID Input */}
              <div className="pt-1">
                <label className="text-[11px] font-medium text-slate-500 block mb-1">
                  Or enter Student ID directly:
                </label>
                <div className="relative">
                  <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetStudentId}
                    onChange={(e) => handleIdChange(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    placeholder="Enter Student ID (e.g. 1)"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SIMULTANEOUS DISPLAY CARD: Only for ADMIN */}
          {role === 'ADMIN' && selectedStudent && (
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-2xl border border-emerald-200/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                Borrower Identification
              </span>
              <span className="px-2.5 py-0.5 text-xs font-bold bg-emerald-600 text-white rounded-full shadow-sm">
                Student ID: #{targetStudentId || '—'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-200/70 text-emerald-800 font-bold flex items-center justify-center text-sm shadow-inner">
                {selectedStudent?.name ? (
                  selectedStudent.name.charAt(0).toUpperCase()
                ) : (
                  <User className="w-5 h-5 text-emerald-700" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-slate-900 text-sm truncate">
                  {borrowerDisplayName}
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                  <span>
                    Name: <strong className="text-slate-800">{selectedStudent?.name || 'Unspecified'}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    ID: <strong className="text-slate-800">#{targetStudentId || 'N/A'}</strong>
                  </span>
                  {selectedStudent?.rollNumber && (
                    <>
                      <span>•</span>
                      <span>
                        Roll: <strong className="text-slate-800">{selectedStudent.rollNumber}</strong>
                      </span>
                    </>
                  )}
                  {selectedStudent?.department && (
                    <>
                      <span>•</span>
                      <span className="text-emerald-700 flex items-center gap-1">
                        <GraduationCap className="w-3 h-3 inline" />
                        {selectedStudent.department}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

          {/* PROMINENT BORROWING LIMIT EXCEEDED WARNING */}
          {isLimitReached && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs space-y-2 text-rose-900 animate-fadeIn">
              <div className="flex items-center gap-2 font-bold text-rose-700">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Borrowing Limit Exceeded ({studentIssuedBooks.length} / 3 Books)</span>
              </div>
              <p className="leading-relaxed text-rose-800 font-medium">
                {borrowerDisplayName} has already issued books more than permitted and he/she will not be allowed to issue books unless the permissible limit is met.
              </p>
              {studentIssuedBooks.length > 0 && (
                <div className="bg-white/90 p-2.5 rounded-xl border border-rose-100 text-[11px] text-slate-700 space-y-1">
                  <span className="font-semibold text-rose-800 block">
                    Currently held books to return first:
                  </span>
                  <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                    {studentIssuedBooks.map((b) => (
                      <li key={b.id}>
                        <span className="font-medium text-slate-800">{b.name}</span> (Book ID #{b.id})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* DUPLICATE TITLE WARNING */}
          {alreadyHasThisTitle && !isLimitReached && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs space-y-2 text-rose-900 animate-fadeIn">
              <div className="flex items-center gap-2 font-bold text-rose-700">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Duplicate Title Restriction</span>
              </div>
              <p className="leading-relaxed text-rose-800 font-medium">
                {borrowerDisplayName} already has an active copy of "{book.name}" currently issued. A borrower cannot borrow more than one copy of the same book title concurrently.
              </p>
            </div>
          )}

          {/* Library Lending Policy */}
          <div className="flex items-start gap-2 p-3 bg-blue-50/80 rounded-xl border border-blue-100 text-[11px] text-blue-800 leading-snug">
            <Info className="w-4 h-4 shrink-0 text-blue-500 mt-0.5" />
            <div>
              Students can borrow up to <strong>3 books</strong> concurrently for <strong>15 days</strong>. Late returns incur standard per-day fine.
            </div>
          </div>

          {/* Admin Approval Notice for Students */}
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
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !targetStudentId || isLimitReached || alreadyHasThisTitle}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition shadow-sm ${
                isLimitReached || alreadyHasThisTitle
                  ? 'bg-rose-600 text-white opacity-80 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20 disabled:opacity-50'
              }`}
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isLimitReached
                ? 'Limit Exceeded (3/3 Books)'
                : alreadyHasThisTitle
                ? 'Already Borrowed (1 Copy Allowed)'
                : role === 'STUDENT'
                ? 'Submit Borrow Request'
                : 'Confirm Issuance'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
