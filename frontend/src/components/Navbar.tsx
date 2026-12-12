import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { 
  BookOpen, 
  UserPlus, 
  PlusCircle, 
  ShieldCheck, 
  LogOut, 
  User, 
  UserCheck, 
  History, 
  Sparkles, 
  Inbox,
  Menu,
  X
} from 'lucide-react';

interface NavbarProps {
  onOpenAddBook: () => void;
  onOpenCreateAdmin: () => void;
  onOpenRegisterStudent: () => void;
  onOpenProfile: () => void;
  onOpenTransactions: () => void;
  onOpenLoginModal: () => void;
  onOpenBorrowRequests?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAddBook,
  onOpenCreateAdmin,
  onOpenRegisterStudent,
  onOpenProfile,
  onOpenTransactions,
  onOpenLoginModal,
  onOpenBorrowRequests,
}) => {
  const { isAuthenticated, username, role, logout } = useAuth();
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setMobileMenuOpen(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || role === 'GUEST') {
      setPendingRequestsCount(0);
      return;
    }
    const updateCount = () => {
      setPendingRequestsCount(borrowRequestStore.getPending().length);
    };
    updateCount();
    const unsub = borrowRequestStore.subscribe(updateCount);
    window.addEventListener('borrow-requests-updated', updateCount);
    if (role === 'ADMIN') {
      borrowRequestStore.syncWithBackend().then(updateCount);
    }
    return () => {
      unsub();
      window.removeEventListener('borrow-requests-updated', updateCount);
    };
  }, [isAuthenticated, role, username]);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand */}
          <div 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} 
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform shrink-0">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <span className="font-bold text-base sm:text-lg text-slate-900 tracking-tight block leading-tight group-hover:text-emerald-700 transition">
                Digital Library
              </span>
              <div className="flex items-center gap-1 sm:gap-1.5 text-xs text-slate-500">
                <Sparkles className="w-3 h-3 text-emerald-500 hidden xs:inline" />
                <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 line-clamp-1">
                  Knowledge &amp; Catalog Portal
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Actions */}
          <div className="hidden lg:flex items-center gap-2">
            {/* Quick Action Buttons according to Role */}
            {role === 'ADMIN' && (
              <>
                <button
                  onClick={onOpenAddBook}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Add Book
                </button>
                <button
                  onClick={onOpenCreateAdmin}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  New Admin
                </button>
              </>
            )}

            {role === 'STUDENT' && (
              <button
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition"
                title="My Profile"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>My Profile</span>
              </button>
            )}

            {/* Approval Requests button for ADMIN (Borrow & Return) */}
            {role === 'ADMIN' && onOpenBorrowRequests && (
              <button
                onClick={onOpenBorrowRequests}
                className={`inline-flex items-center gap-1.5 sm:gap-2 text-xs font-medium px-2.5 sm:px-3 py-2 rounded-lg transition border ${
                  pendingRequestsCount > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                }`}
                title="View student borrow & return requests awaiting approval"
              >
                <div className="relative flex items-center justify-center">
                  <Inbox className={`w-3.5 h-3.5 ${pendingRequestsCount > 0 ? 'text-amber-600' : 'text-slate-600'}`} />
                  {pendingRequestsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                  )}
                </div>
                <span className="font-semibold">Approvals</span>
                {pendingRequestsCount > 0 ? (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-amber-500 text-white flex items-center justify-center">
                    {pendingRequestsCount}
                  </span>
                ) : null}
              </button>
            )}

            {/* Transactions audit */}
            {isAuthenticated && (
              <button
                onClick={onOpenTransactions}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition"
                title="View Transactions"
              >
                <History className="w-3.5 h-3.5" />
                <span>Transactions</span>
              </button>
            )}

            {/* Register Student Button - STRICTLY ADMIN ONLY */}
            {role === 'ADMIN' && (
              <button
                onClick={onOpenRegisterStudent}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition"
                title="Register Student"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Student</span>
              </button>
            )}

            {/* User Profile / Status */}
            {isAuthenticated ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shadow-sm shrink-0">
                    <User className="w-4 h-4 text-slate-600" />
                  </div>
                  <div className="text-right">
                    <span className="block text-xs font-semibold text-slate-800 leading-tight truncate max-w-[110px]">
                      {username}
                    </span>
                    <span
                      className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded leading-none ${
                        role === 'ADMIN'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {role}
                    </span>
                  </div>
                </div>
                <button
                  onClick={logout}
                  className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <button
                  onClick={onOpenLoginModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-sm shadow-emerald-600/30"
                  title="Sign In"
                >
                  <User className="w-4 h-4" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile & Tablet Header Controls (< lg) */}
          <div className="flex lg:hidden items-center gap-1.5">
            {!isAuthenticated ? (
              /* Single Direct Sign In for guests: no hamburger menu needed since there are no authenticated actions */
              <button
                onClick={onOpenLoginModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-sm shadow-emerald-600/30"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            ) : (
              /* Hamburger Toggle for authenticated users */
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="relative p-2 rounded-xl text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                {!mobileMenuOpen && role === 'ADMIN' && pendingRequestsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-amber-500 text-white flex items-center justify-center animate-pulse">
                    {pendingRequestsCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Menu: Only for authenticated users */}
      {mobileMenuOpen && isAuthenticated && (
        <div className="lg:hidden border-t border-slate-200 bg-white/98 backdrop-blur-md px-4 py-4 space-y-3 shadow-xl animate-fadeIn">
          {/* User Status Bar */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 font-bold">
                <User className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs font-bold text-slate-900 leading-tight">
                  {username}
                </span>
                <span
                  className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded leading-none mt-0.5 ${
                    role === 'ADMIN'
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {role}
                </span>
              </div>
            </div>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>

          {/* Action List in Mobile Menu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {role === 'ADMIN' && (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAddBook();
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold border border-emerald-200 transition"
                >
                  <PlusCircle className="w-4 h-4 text-emerald-600" />
                  <span>Add Book / Bulk Upload</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenCreateAdmin();
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-purple-50 text-purple-800 hover:bg-purple-100 text-xs font-semibold border border-purple-200 transition"
                >
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>Register New Admin</span>
                </button>

                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenRegisterStudent();
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-semibold border border-slate-200 transition"
                >
                  <UserPlus className="w-4 h-4 text-slate-600" />
                  <span>Register Student</span>
                </button>

                {onOpenBorrowRequests && (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenBorrowRequests();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-semibold border border-amber-300 transition"
                  >
                    <div className="flex items-center gap-2">
                      <Inbox className="w-4 h-4 text-amber-600" />
                      <span>Approval Requests</span>
                    </div>
                    {pendingRequestsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                        {pendingRequestsCount} Pending
                      </span>
                    )}
                  </button>
                )}
              </>
            )}

            {role === 'STUDENT' && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenProfile();
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50 text-blue-800 hover:bg-blue-100 text-xs font-semibold border border-blue-200 transition"
              >
                <UserCheck className="w-4 h-4 text-blue-600" />
                <span>My Profile</span>
              </button>
            )}

            {isAuthenticated && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenTransactions();
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-semibold border border-slate-200 transition"
              >
                <History className="w-4 h-4 text-slate-600" />
                <span>Transaction History</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
