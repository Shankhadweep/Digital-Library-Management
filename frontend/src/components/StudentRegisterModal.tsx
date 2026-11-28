import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CreateStudentPayload, Student } from '../types';
import { studentService } from '../api/studentService';
import { useToast } from '../context/ToastContext';
import { X, UserPlus, Loader2, Eye, EyeOff } from 'lucide-react';

const STANDARD_DEPARTMENTS = [
  'COMPUTER_SCIENCE',
  'MECHANICAL',
  'ELECTRICAL',
  'CIVIL',
  'ELECTRONICS',
  'CHEMICAL',
  'PHYSICS',
  'MATHEMATICS',
  'BIOTECHNOLOGY',
  'DATA_SCIENCE',
  'AEROSPACE',
  'BUSINESS',
];

const getStoredCustomDepts = (): string[] => {
  try {
    const raw = localStorage.getItem('lib_custom_departments');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const storeCustomDept = (dept: string) => {
  if (!dept || !dept.trim()) return;
  const clean = dept.trim().toUpperCase().replace(/\s+/g, '_');
  try {
    const list = getStoredCustomDepts();
    if (!list.includes(clean)) {
      list.push(clean);
      localStorage.setItem('lib_custom_departments', JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
};

const initialFormData: CreateStudentPayload = {
  name: '',
  department: 'COMPUTER_SCIENCE',
  rollNumber: '',
  email: '',
  country: '',
  username: '',
  password: '',
};

interface StudentRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStudentRegistered?: () => void;
}

export const StudentRegisterModal: React.FC<StudentRegisterModalProps> = ({
  isOpen,
  onClose,
  onStudentRegistered,
}) => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isCustomDept, setIsCustomDept] = useState(false);
  const [formData, setFormData] = useState<CreateStudentPayload>(initialFormData);
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);
  const [serverDepartments, setServerDepartments] = useState<string[]>([]);
  const [customDepts, setCustomDepts] = useState<string[]>(() => getStoredCustomDepts());

  // Load existing departments and students from DB to harvest all registered departments
  const loadDepartments = async () => {
    try {
      const depts = await studentService.getDistinctDepartments();
      if (Array.isArray(depts) && depts.length > 0) {
        setServerDepartments(depts);
      }
    } catch {
      // Unauthenticated or network fallback
    }
    try {
      const students = await studentService.getAllStudents();
      if (Array.isArray(students)) {
        setExistingStudents(students);
      }
    } catch {
      // Fallback
    }
  };

  const allDepartmentsList = useMemo(() => {
    const set = new Set<string>(STANDARD_DEPARTMENTS);
    serverDepartments.forEach((d) => {
      if (d && d.trim()) set.add(d.trim().toUpperCase().replace(/\s+/g, '_'));
    });
    customDepts.forEach((d) => {
      if (d && d.trim()) set.add(d.trim().toUpperCase().replace(/\s+/g, '_'));
    });
    existingStudents.forEach((s) => {
      if (s.department && s.department.trim()) {
        set.add(s.department.trim().toUpperCase().replace(/\s+/g, '_'));
      }
    });
    if (formData.department && formData.department.trim()) {
      set.add(formData.department.trim().toUpperCase().replace(/\s+/g, '_'));
    }
    return Array.from(set).sort();
  }, [serverDepartments, existingStudents, customDepts, formData.department]);

  const resetForm = () => {
    setFormData(initialFormData);
    setShowPassword(false);
    setIsCustomDept(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
      setCustomDepts(getStoredCustomDepts());
      loadDepartments();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenDept = formData.department.trim().toUpperCase().replace(/\s+/g, '_');
    if (!chosenDept) {
      showToast('Please select or enter a department.', 'error');
      return;
    }
    if (
      !formData.name.trim() ||
      !formData.rollNumber.trim() ||
      !formData.email.trim() ||
      !formData.username.trim() ||
      !formData.password.trim()
    ) {
      showToast('Please fill in all mandatory fields.', 'error');
      return;
    }

    try {
      setLoading(true);
      const payload: CreateStudentPayload = {
        ...formData,
        department: chosenDept,
      };
      const student = await studentService.registerStudent(payload);
      storeCustomDept(chosenDept);
      setCustomDepts((prev) => (prev.includes(chosenDept) ? prev : [...prev, chosenDept]));
      setServerDepartments((prev) => (prev.includes(chosenDept) ? prev : [...prev, chosenDept]));
      setExistingStudents((prev) => [...prev, student]);

      showToast(
        `Student "${student.name}" (Roll: ${student.rollNumber}) registered with ID #${student.id}!`,
        'success'
      );
      onStudentRegistered?.();
      handleClose();
    } catch (err: unknown) {
      let errorMsg = err instanceof Error ? err.message : 'Registration failed';
      if (
        errorMsg.toLowerCase().includes('duplicate') ||
        errorMsg.toLowerCase().includes('already') ||
        errorMsg.includes('UK')
      ) {
        errorMsg = 'A student with this Username, Email Address, or Roll Number is already registered.';
      }
      showToast(errorMsg, 'error', 'Registration Failed');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Register Student</h3>
              <p className="text-xs text-slate-500">Create a student membership account</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
          {/* Hidden dummy fields to capture aggressive browser autofill */}
          <input
            type="text"
            name="fake_student_username_capture"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden pointer-events-none opacity-0 h-0 w-0 absolute"
          />
          <input
            type="password"
            name="fake_student_password_capture"
            tabIndex={-1}
            aria-hidden="true"
            className="hidden pointer-events-none opacity-0 h-0 w-0 absolute"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Maya Lin"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Department <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nextMode = !isCustomDept;
                    setIsCustomDept(nextMode);
                    if (nextMode) {
                      setFormData((prev) => ({ ...prev, department: '' }));
                    } else {
                      setFormData((prev) => ({
                        ...prev,
                        department: prev.department && prev.department.trim() ? prev.department : 'COMPUTER_SCIENCE',
                      }));
                    }
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  {isCustomDept ? 'Choose from list' : '+ Custom Department'}
                </button>
              </div>
              {isCustomDept ? (
                <input
                  type="text"
                  required
                  placeholder="e.g. Architecture, Economics, Design..."
                  value={formData.department}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      department: e.target.value.toUpperCase().replace(/\s+/g, '_'),
                    })
                  }
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white"
                />
              ) : (
                <select
                  value={formData.department}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setIsCustomDept(true);
                      setFormData({ ...formData, department: '' });
                    } else {
                      setFormData({ ...formData, department: e.target.value });
                    }
                  }}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white"
                >
                  {allDepartmentsList.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept.replace(/_/g, ' ')}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Add Custom Department...</option>
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Roll Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. CS2026-088"
                value={formData.rollNumber}
                onChange={(e) => setFormData({ ...formData, rollNumber: e.target.value })}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                placeholder="e.g. maya@univ.edu"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
            <input
              type="text"
              placeholder="e.g. India"
              value={formData.country}
              onChange={(e) => setFormData({ ...formData, country: e.target.value })}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
              Login Credentials
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="new_student_username_field"
                  id="new_student_username_field"
                  required
                  autoComplete="new-username-field"
                  data-lpignore="true"
                  data-form-type="other"
                  readOnly
                  onFocus={(e) => e.target.removeAttribute('readonly')}
                  placeholder="e.g. mayal"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="new_student_password_field"
                    id="new_student_password_field"
                    required
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    readOnly
                    onFocus={(e) => e.target.removeAttribute('readonly')}
                    placeholder="••••••••"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full pl-3.5 pr-10 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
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
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition shadow-sm shadow-blue-600/20 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Complete Registration
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
