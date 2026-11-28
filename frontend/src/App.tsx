import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { useToast } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { BookList } from './components/BookList';
import { AddBookModal } from './components/AddBookModal';
import { CreateAdminModal } from './components/CreateAdminModal';
import { StudentRegisterModal } from './components/StudentRegisterModal';
import { StudentProfileModal } from './components/StudentProfileModal';
import { IssueBookModal } from './components/IssueBookModal';
import { TransactionModal } from './components/TransactionModal';
import { LoginModal } from './components/LoginModal';
import { BorrowRequestsModal } from './components/BorrowRequestsModal';
import { Book, CreateBookPayload } from './types';
import { BookOpen, Sparkles } from 'lucide-react';

export const App: React.FC = () => {
  const { 
    isAuthenticated, 
    role, 
    username, 
    isLoginOpen, 
    openLoginModal, 
    closeLoginModal 
  } = useAuth();
  const { showToast } = useToast();

  // Modals state
  const [isAddBookOpen, setIsAddBookOpen] = useState(false);
  const [addBookInitialData, setAddBookInitialData] = useState<Partial<CreateBookPayload> | null>(null);
  const [isCreateAdminOpen, setIsCreateAdminOpen] = useState(false);
  const [isRegisterStudentOpen, setIsRegisterStudentOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isTransactionsOpen, setIsTransactionsOpen] = useState(false);
  const [isBorrowRequestsOpen, setIsBorrowRequestsOpen] = useState(false);

  // Selected book for issuance
  const [selectedBookForIssue, setSelectedBookForIssue] = useState<Book | null>(null);

  // Catalog refresh state
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const triggerRefresh = () => setRefreshTrigger((prev) => prev + 1);

  // Whenever user signs in, logs out, or switches role/account, close all open modals
  useEffect(() => {
    setSelectedBookForIssue(null);
    setAddBookInitialData(null);
    setIsAddBookOpen(false);
    setIsCreateAdminOpen(false);
    setIsRegisterStudentOpen(false);
    setIsProfileOpen(false);
    setIsTransactionsOpen(false);
    setIsBorrowRequestsOpen(false);
    closeLoginModal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isAuthenticated, username, role]);

  const handleOpenIssue = (book: Book) => {
    if (!isAuthenticated || role === 'GUEST') {
      showToast('Please sign in with your student or admin credentials to borrow books.', 'info', 'Authentication Required');
      openLoginModal();
      return;
    }
    setSelectedBookForIssue(book);
  };

  const handleOpenAddBook = () => {
    setAddBookInitialData(null);
    setIsAddBookOpen(true);
  };

  const handleAddCopy = (book: Book) => {
    setAddBookInitialData({
      name: book.name,
      genre: book.genre,
      isAvailable: true,
      authorName: book.author?.name || '',
      authorEmail: book.author?.email || '',
      authorCountry: book.author?.country || '',
    });
    setIsAddBookOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navbar */}
      <Navbar
        onOpenAddBook={handleOpenAddBook}
        onOpenCreateAdmin={() => setIsCreateAdminOpen(true)}
        onOpenRegisterStudent={() => setIsRegisterStudentOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenTransactions={() => setIsTransactionsOpen(true)}
        onOpenLoginModal={openLoginModal}
        onOpenBorrowRequests={() => setIsBorrowRequestsOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
        {/* Welcome Hero / Status Banner */}
        <section className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 rounded-2xl sm:rounded-3xl p-5 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 sm:gap-6">
            {/* Left Column: Greeting & Info */}
            <div className="max-w-2xl space-y-2.5 sm:space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Smart Library Portal
              </div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight">
                Digital Library Management System
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                {!isAuthenticated
                  ? 'Browse library catalog and book availability. Sign in with your student or admin credentials to borrow, request, or return books.'
                  : role === 'STUDENT'
                  ? 'Explore library books, track your active loans, and request books for your student account.'
                  : 'Manage catalog collections, approve student requests, and oversee library inventory.'}
              </p>

              {/* Status Badge */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                {!isAuthenticated ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-xs text-slate-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Guest Mode &bull; View-only catalog</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-xs text-slate-200">
                    <span>Logged in as <strong>{username}</strong></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="font-mono text-[11px] uppercase text-emerald-300">{role}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Books Catalog Grid with search, filter, and card actions */}
        <BookList
          onOpenIssueModal={handleOpenIssue}
          onAddCopy={handleAddCopy}
          refreshTrigger={refreshTrigger}
        />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span className="font-semibold text-slate-700">Digital Library Frontend</span>
          </div>
          <div>
            Built with React 18, TypeScript, Vite &amp; Tailwind CSS
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AddBookModal
        isOpen={isAddBookOpen}
        initialData={addBookInitialData}
        onClose={() => {
          setIsAddBookOpen(false);
          setAddBookInitialData(null);
        }}
        onBookAdded={triggerRefresh}
      />

      <CreateAdminModal
        key={isCreateAdminOpen ? 'create-admin-open' : 'create-admin-closed'}
        isOpen={isCreateAdminOpen}
        onClose={() => setIsCreateAdminOpen(false)}
      />

      <StudentRegisterModal
        key={isRegisterStudentOpen ? 'register-student-open' : 'register-student-closed'}
        isOpen={isRegisterStudentOpen}
        onClose={() => setIsRegisterStudentOpen(false)}
        onStudentRegistered={triggerRefresh}
      />

      <StudentProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />

      <IssueBookModal
        book={selectedBookForIssue}
        isOpen={!!selectedBookForIssue}
        onClose={() => setSelectedBookForIssue(null)}
        onSuccess={triggerRefresh}
      />

      <TransactionModal
        isOpen={isTransactionsOpen}
        onClose={() => setIsTransactionsOpen(false)}
      />

      <BorrowRequestsModal
        isOpen={isBorrowRequestsOpen}
        onClose={() => setIsBorrowRequestsOpen(false)}
        onRefresh={triggerRefresh}
      />

      <LoginModal
        isOpen={isLoginOpen}
        onClose={closeLoginModal}
      />
    </div>
  );
};
