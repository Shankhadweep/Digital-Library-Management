import React from 'react';
import { Book } from '../types';
import { useAuth } from '../context/AuthContext';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { BookCoverPreview } from './BookCoverPreview';
import {
  User,
  Mail,
  Globe,
  Layers,
  ArrowDownRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';

export interface BookGroup {
  name: string;
  genre: string;
  author: Book['author'];
  copies: Book[];
}

interface GroupedBookCardProps {
  group: BookGroup;
  onRefresh: () => void;
  onOpenIssueModal: (book: Book) => void;
  onAddCopy?: (book: Book) => void;
  onOpenCopiesModal: (group: BookGroup) => void;
}

export const GroupedBookCard: React.FC<GroupedBookCardProps> = ({
  group,
  onOpenCopiesModal,
  onOpenIssueModal,
}) => {
  const { isAuthenticated, role, studentId, studentProfile } = useAuth();
  const totalCopies = group.copies?.length || 0;
  const availableCopies = group.copies ? group.copies.filter((b) => b.isAvailable).length : 0;
  const issuedCopies = totalCopies - availableCopies;
  const firstAvailableCopy = group.copies ? group.copies.find((b) => b.isAvailable) : undefined;

  const currentStudentId = studentId || studentProfile?.id;
  const isAlreadyBorrowedByMe =
    isAuthenticated &&
    role === 'STUDENT' &&
    Boolean(
      group.copies?.some(
        (b) =>
          !b.isAvailable &&
          ((currentStudentId && b.student?.id === currentStudentId) ||
            (studentProfile?.rollNumber &&
              b.student?.rollNumber?.toLowerCase() === studentProfile.rollNumber.toLowerCase()))
      )
    );

  const myPendingRequest =
    isAuthenticated && role === 'STUDENT' && currentStudentId
      ? borrowRequestStore.getPendingForBookTitleAndStudent(group.name, currentStudentId)
      : undefined;

  const getGenreColor = (genre?: string) => {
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
    <div
      onClick={() => onOpenCopiesModal(group)}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between p-5 relative overflow-hidden group"
    >
      <div>
        {/* Top Badges */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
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
          </div>

          <div className="flex items-center gap-1 text-xs">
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
        </div>

        {/* Cover & Title */}
        <div className="flex items-start gap-3 mb-3">
          <BookCoverPreview
            title={group.name}
            author={group.author?.name}
            size="sm"
          />
          <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2 group-hover:text-emerald-700 transition">
            {group.name}
          </h3>
        </div>

        {/* Author Details */}
        <div className="space-y-1.5 text-xs text-slate-600 mb-4 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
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
          <span className="text-slate-500 text-[11px]">Inventory:</span>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="text-emerald-700">{availableCopies} Free</span>
            <span>•</span>
            <span className="text-rose-700">{issuedCopies} Borrowed</span>
          </div>
        </div>

        {/* Student Quick Action / Status */}
        {isAuthenticated && role === 'STUDENT' && (
          isAlreadyBorrowedByMe ? (
            <div className="mt-3 py-2 px-3 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Already Borrowed (1 Copy Active)</span>
            </div>
          ) : myPendingRequest ? (
            <div className="mt-3 py-2 px-3 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Requested (Pending Approval)</span>
            </div>
          ) : availableCopies > 0 && firstAvailableCopy ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenIssueModal(firstAvailableCopy);
              }}
              className="w-full mt-3 py-2 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-sm shadow-emerald-600/20 inline-flex items-center justify-center gap-1.5"
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>Issue Next Free Book</span>
            </button>
          ) : (
            <div className="mt-3 py-1.5 px-3 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 text-center text-[11px] font-medium">
              All Copies Currently Borrowed
            </div>
          )
        )}
      </div>

      {/* Footer Hint */}
      <div className="pt-3 mt-3 border-t border-slate-100 text-center">
        <span className="text-[11px] font-medium text-slate-400 group-hover:text-emerald-600 transition">
          {!isAuthenticated || role === 'GUEST'
            ? `Click to view all ${totalCopies} ${totalCopies === 1 ? 'copy' : 'copies'} (View Only)`
            : role === 'STUDENT'
            ? 'Click to view all copy details'
            : `Click to view & manage all ${totalCopies} ${totalCopies === 1 ? 'copy' : 'copies'}`}
        </span>
      </div>
    </div>
  );
};
