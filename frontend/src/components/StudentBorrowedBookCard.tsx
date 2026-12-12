import React, { useState } from 'react';
import { Book } from '../types';
import { BookCoverPreview } from './BookCoverPreview';
import { 
  BookOpen, 
  User, 
  Calendar, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowUpLeft, 
  Loader2, 
  Coins, 
  Layers 
} from 'lucide-react';

interface StudentBorrowedBookCardProps {
  book: Book;
  copyNumber?: number;
  issueDateStr?: string;
  dueDateStr?: string;
  daysPassed?: number;
  daysLeft?: number;
  daysOverdue?: number;
  fine?: number;
  isUnderFine?: boolean;
  isReturnPending?: boolean;
  onReturn: (book: Book, calculatedFine: number) => Promise<void>;
}

export const StudentBorrowedBookCard: React.FC<StudentBorrowedBookCardProps> = ({
  book,
  copyNumber,
  issueDateStr,
  dueDateStr,
  daysLeft = 15,
  daysOverdue = 0,
  fine = 0,
  isUnderFine = false,
  isReturnPending = false,
  onReturn,
}) => {
  const [loading, setLoading] = useState(false);

  const handleReturnClick = async () => {
    if (isReturnPending) return;
    try {
      setLoading(true);
      await onReturn(book, fine);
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
    <div className={`bg-white rounded-2xl border transition shadow-sm hover:shadow-md p-5 flex flex-col justify-between relative overflow-hidden group ${
      isReturnPending
        ? 'border-amber-300 ring-1 ring-amber-300/50 bg-amber-50/10'
        : isUnderFine
        ? 'border-rose-300 ring-1 ring-rose-300/50'
        : 'border-slate-200'
    }`}>
      {/* Top Banner & Genre */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[11px] font-semibold tracking-wide uppercase px-2.5 py-0.5 rounded-full border ${getGenreColor(
                book.genre
              )}`}
            >
              {book.genre ? book.genre.replace('_', ' ') : 'GENERAL'}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Layers className="w-3 h-3" />
              Copy #{copyNumber || 1}
            </span>
          </div>

          {/* Status Badge */}
          {isReturnPending ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
              <Clock className="w-3 h-3 text-amber-600" />
              Return Pending
            </span>
          ) : isUnderFine ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 animate-pulse">
              <AlertTriangle className="w-3 h-3 text-rose-600" />
              Under Fine
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              Active Loan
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
            <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2">
              {book.name}
            </h3>
            <span className="font-mono text-[10px] font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
              ID: #{book.id}
            </span>
          </div>
        </div>

        {/* Author Details */}
        <div className="text-xs text-slate-600 mb-4 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 flex items-center gap-2">
          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="font-medium text-slate-800 truncate">
            {book.author?.name || 'Unknown Author'}
          </span>
        </div>

        {/* Loan & Due Dates Section */}
        <div className="space-y-2 mb-4 bg-slate-50/50 p-3 rounded-xl border border-slate-100 text-xs">
          <div className="flex items-center justify-between text-slate-600">
            <span className="flex items-center gap-1.5 text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Date Borrowed:
            </span>
            <span className="font-medium text-slate-800">{issueDateStr || 'Recently'}</span>
          </div>

          <div className="flex items-center justify-between text-slate-600">
            <span className="flex items-center gap-1.5 text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Due Date:
            </span>
            <span className={`font-semibold ${isUnderFine ? 'text-rose-600' : 'text-slate-800'}`}>
              {dueDateStr || 'Within 15 days'}
            </span>
          </div>

          {/* Overdue / Fine Notice */}
          <div className={`pt-2 border-t flex items-center justify-between text-xs ${
            isUnderFine ? 'border-rose-200 text-rose-700' : 'border-slate-200/60 text-slate-600'
          }`}>
            <span className="flex items-center gap-1 font-medium">
              {isUnderFine ? (
                <>
                  <Coins className="w-3.5 h-3.5 text-rose-600" />
                  Overdue Penalty:
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Borrowing Standing:
                </>
              )}
            </span>
            <span className="font-bold">
              {isUnderFine ? (
                <span className="text-rose-700 font-extrabold text-sm">₹{fine} ({daysOverdue}d overdue)</span>
              ) : (
                <span className="text-emerald-700 font-semibold">{daysLeft} days remaining (₹0 fine)</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Return Action Button */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 font-mono text-[11px] text-slate-400">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Physical Copy</span>
        </div>

        {isReturnPending ? (
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 font-semibold text-xs cursor-not-allowed opacity-90 shadow-sm"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
            Return Requested (Awaiting Admin)
          </button>
        ) : (
          <button
            onClick={handleReturnClick}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition shadow-sm shadow-rose-600/20 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowUpLeft className="w-3.5 h-3.5" />
            )}
            Return This Book
          </button>
        )}
      </div>
    </div>
  );
};
