import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { adminService } from '../api/adminService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { X, ShieldCheck, Loader2, AlertCircle, Key, Eye, EyeOff } from 'lucide-react';

interface CreateAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateAdminModal: React.FC<CreateAdminModalProps> = ({ isOpen, onClose }) => {
  const { isAuthenticated, role, loginDemoAdmin } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const resetForm = () => {
    setName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // Ensure form state is completely pristine whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated || role !== 'ADMIN') {
      showToast('You must be authenticated as an ADMIN to create new administrators.', 'error', 'Permission Denied');
      return;
    }

    if (!name.trim()) {
      showToast('Please enter the Admin full name.', 'error');
      return;
    }

    if (!username.trim()) {
      showToast('Please enter a login username for the new Admin.', 'error');
      return;
    }

    if (!password.trim()) {
      showToast('Please enter a login password for the new Admin.', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await adminService.createAdmin({
        name: name.trim(),
        username: username.trim(),
        password: password.trim(),
      });

      showToast(
        `Admin "${res.name}" (ID #${res.id}) created successfully with login username "${username.trim()}"!`,
        'success',
        'Admin Created'
      );
      handleClose();
    } catch (err: unknown) {
      let errorMsg = err instanceof Error ? err.message : 'Failed to create admin';
      if (
        errorMsg.toLowerCase().includes('duplicate') ||
        errorMsg.toLowerCase().includes('already taken') ||
        errorMsg.toLowerCase().includes('already exists') ||
        errorMsg.includes('UK')
      ) {
        errorMsg = `An account with username "${username.trim()}" already exists. Please choose a different username.`;
      }
      showToast(errorMsg, 'error', 'Error Creating Admin');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLoginAdmin = async () => {
    try {
      setLoading(true);
      await loginDemoAdmin();
      showToast('Authenticated as Demo Admin (admin / admin123)', 'success');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Create Admin</h3>
              <p className="text-xs text-slate-500">Add a new library system administrator</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth warning if not signed in as ADMIN */}
        {(!isAuthenticated || role !== 'ADMIN') && (
          <div className="mb-4 p-3 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                You are currently signed in as <strong>{role || 'GUEST'}</strong>. Only users with the <strong>ADMIN</strong> authority can create other admins.
              </span>
            </div>
            <button
              type="button"
              onClick={handleQuickLoginAdmin}
              className="w-full py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <Key className="w-3.5 h-3.5" />
              Sign In as Demo Admin
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
          {/* Hidden dummy fields to capture aggressive browser autofill */}
          <input
            type="text"
            name="fake_username_capture"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden pointer-events-none opacity-0 h-0 w-0 absolute"
          />
          <input
            type="password"
            name="fake_password_capture"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden pointer-events-none opacity-0 h-0 w-0 absolute"
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Admin Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              name="new_admin_full_name"
              required
              placeholder="e.g. Eleanor Vance"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Login Username <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              name="new_admin_username_field"
              id="new_admin_username_field"
              required
              autoComplete="new-username-field"
              data-lpignore="true"
              data-form-type="other"
              readOnly
              onFocus={(e) => e.target.removeAttribute('readonly')}
              placeholder="e.g. eleanor_admin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Login Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="new_admin_password_field"
                id="new_admin_password_field"
                required
                autoComplete="new-password"
                data-lpignore="true"
                data-form-type="other"
                readOnly
                onFocus={(e) => e.target.removeAttribute('readonly')}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !isAuthenticated || role !== 'ADMIN'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition shadow-sm shadow-purple-600/20 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Admin
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
