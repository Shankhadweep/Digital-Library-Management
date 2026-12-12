import React, { useState } from 'react';
import { Book } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { transactionService } from '../api/transactionService';
import { transactionStore } from '../api/transactionStore';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { bookService } from '../api/bookService';
import { BookCoverPreview } from './BookCoverPreview';
import { 
  Book as BookIcon, 
  User, 
  Mail, 
  Globe, 
  ArrowDownRight, 
  ArrowUpLeft, 
  Loader2, 
  Layers, 
  Plus,
  Clock,
  Trash2
} from 'lucide-react';

interface BookCardProps {
  book: Book;
  onRefresh: () => void;
  onOpenIssueModal: (book: Book) => void;
  copyNumber?: number;
  totalCopies?: number;
  onAddCopy?: (book: Book) => void;
  isTitleBorrowedByMe?: boolean;
}

export const BookCard: React.FC<BookCardProps> = ({ 
  book, 
  onRefresh, 
  onOpenIssueModal,
  copyNumber,
  totalCopies,
  onAddCopy,
  isTitleBorrowedByMe
}) => {
  const { isAuthenticated, studentId, role, studentProfile, username } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteBook = async () => {
    if (role !== 'ADMIN') return;
    if (!book.isAvailable || book.student) {
      showToast('Return this book before deleting it from the catalog.', 'error', 'Book Currently Issued');
      return;
    }
    if (!window.confirm(`Delete "${book.name}" (ID #${book.id}) permanently from the database?`)) {
      return;
    }
    try {
      setDeleting(true);
      await bookService.deleteBook(book.id);
      showToast(`Book "${book.name}" (ID #${book.id}) deleted from catalog.`, 'success');
      onRefresh();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to delete book';
      showToast(errorMsg, 'error', 'Delete Failed');
    } finally {
      setDeleting(false);
    }
  };

  const currentStudentId = studentId || studentProfile?.id;

  const isBorrowedByMe =
    isAuthenticated &&
    role === 'STUDENT' &&
    Boolean(
      (currentStudentId && book.student?.id === currentStudentId) ||
        (studentProfile?.rollNumber &&
          book.student?.rollNumber?.toLowerCase() === studentProfile.rollNumber.toLowerCase())
    );

  const myPendingRequest =
    isAuthenticated && role === 'STUDENT' && currentStudentId
      ? borrowRequestStore.getPendingForBookTitleAndStudent(book.name, currentStudentId)
      : undefined;

  const myPendingReturn =
    isAuthenticated && role === 'STUDENT' && currentStudentId
      ? borrowRequestStore.getPendingReturnForBookAndStudent(book.id, currentStudentId)
      : undefined;

  const handleQuickReturn = async () => {
    if (!isAuthenticated || role === 'GUEST') {
      showToast('You must be logged in with user credentials to return books.', 'error');
      return;
    }
    // If student is returning, submit return approval request to admin!
    if (role === 'STUDENT') {
      const sId = studentId || book.student?.id;
      if (!sId) {
        showToast('Could not resolve your student profile', 'error');
        return;
      }
      if (myPendingReturn) {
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
      showToast(
        `Return request submitted for "${book.name}"! Waiting for Admin approval.`,
        'info',
        'Return Request Submitted'
      );
      onRefresh();
      return;
    }

    // Direct return for ADMIN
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
      setLoading(true);
      const returnTxnId = await transactionService.returnBook(targetStudentId, book.id);

      // Record return transaction for audit history
      transactionStore.record(
        'RETURN',
        returnTxnId || `txn-return-${Date.now()}`,
        book.student || { id: targetStudentId, name: `Student #${targetStudentId}` },
        book
      );

      showToast(`Book "${book.name}" returned successfully!`, 'success');
      onRefresh();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to return book';
      showToast(errorMsg, 'error', 'Return Failed');
    } finally {
      setLoading(false);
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

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between p-5 relative overflow-hidden group">
      {/* Top Banner & Genre */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[11px] font-semibold tracking-wide uppercase px-2.5 py-0.5 rounded-full border ${getGenreColor(
                book.genre
              )}`}
            >
              {book.genre.replace('_', ' ')}
            </span>
            {role === 'ADMIN' && totalCopies && totalCopies > 1 && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200"
                title={`Physical Copy ${copyNumber} of ${totalCopies} total copies`}
              >
                <Layers className="w-3 h-3" />
                Copy {copyNumber} of {totalCopies}
              </span>
            )}
          </div>
          {myPendingRequest ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
              <Clock className="w-3 h-3 text-amber-600" />
              Borrow Pending
            </span>
          ) : myPendingReturn ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
              <Clock className="w-3 h-3 text-amber-600" />
              Return Pending
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full ${
                book.isAvailable
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  book.isAvailable ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              {book.isAvailable ? 'Available' : 'Issued'}
            </span>
          )}
        </div>

        {/* Book Cover, Title & ID */}
        <div className="flex items-start gap-3 mb-3">
          <BookCoverPreview
            title={book.name}
            author={book.author?.name}
            size="sm"
          />
          <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
            <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2 group-hover:text-emerald-700 transition">
              {book.name}
            </h3>
            {role === 'ADMIN' && (
              <span className="font-mono text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                ID: {book.id}
              </span>
            )}
          </div>
        </div>

        {/* Author Details */}
        <div className="space-y-1.5 text-xs text-slate-600 mb-4 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
          <div className="flex items-center gap-2">
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-medium text-slate-800 truncate">
              {book.author?.name || 'Unknown Author'}
            </span>
          </div>
          {book.author?.email && (
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 truncate">{book.author.email}</span>
            </div>
          )}
          {book.author?.country && (
            <div className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 truncate">{book.author.country}</span>
            </div>
          )}
        </div>

        {/* Borrower details if issued (ADMIN only) */}
        {role === 'ADMIN' && !book.isAvailable && book.student && (
          <div className="mb-4 p-2.5 bg-rose-50/80 border border-rose-200/80 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 truncate">
              <User className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span className="truncate">Borrowed by: <strong>{book.student.name}</strong></span>
            </div>
            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-200/70 text-rose-900 shrink-0">
              ID: {book.student.id}
            </span>
          </div>
        )}
      </div>

      {/* Footer Info & Actions */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-1 font-mono">
          <BookIcon className="w-3.5 h-3.5 text-slate-400" />
          <span>Issued: {book.issueCount || 0} times</span>
        </div>

        <div className="flex items-center gap-1.5">
          {role === 'ADMIN' && (
            <button
              type="button"
              onClick={handleDeleteBook}
              disabled={deleting || !book.isAvailable || !!book.student}
              title={
                !book.isAvailable || book.student
                  ? 'Return book before deleting'
                  : `Delete "${book.name}" (ID #${book.id})`
              }
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:border-rose-300 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 font-medium text-xs transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {deleting ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Trash2 className="w-3 h-3 text-rose-600" />
              )}
            </button>
          )}
          {role === 'ADMIN' && onAddCopy && (
            <button
              type="button"
              onClick={() => onAddCopy(book)}
              title={`Add another copy of "${book.name}" to inventory`}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:border-indigo-300 bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 font-medium text-xs transition"
            >
              <Plus className="w-3 h-3 text-indigo-600" />
              <span className="text-[11px]">Copy</span>
            </button>
          )}

          {!isAuthenticated || role === 'GUEST' ? (
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border ${
                book.isAvailable
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {book.isAvailable ? 'Available' : 'Issued'}
            </span>
          ) : myPendingRequest ? (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 font-semibold text-xs border border-amber-200">
              <Clock className="w-3 h-3 text-amber-600" />
              Requested
            </span>
          ) : myPendingReturn ? (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 font-semibold text-xs border border-amber-200">
              <Clock className="w-3 h-3 text-amber-600" />
              Return Pending
            </span>
          ) : isBorrowedByMe ? (
            <button
              onClick={handleQuickReturn}
              disabled={loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm shadow-rose-600/20 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUpLeft className="w-3.5 h-3.5" />
              )}
              Return
            </button>
          ) : role === 'STUDENT' && isTitleBorrowedByMe ? (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200"
              title="You already hold an active copy of this book title"
            >
              Already Borrowed
            </span>
          ) : book.isAvailable ? (
            <button
              onClick={() => onOpenIssueModal(book)}
              disabled={loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition shadow-sm shadow-emerald-600/20 disabled:opacity-50"
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              {role === 'STUDENT' ? 'Issue Next Free Book' : 'Issue'}
            </button>
          ) : role === 'ADMIN' ? (
            <button
              onClick={handleQuickReturn}
              disabled={loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm shadow-rose-600/20 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUpLeft className="w-3.5 h-3.5" />
              )}
              Return
            </button>
          ) : (
            <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
              Issued
            </span>
          )}
        </div>
      </div>
     </div>
  );
};
