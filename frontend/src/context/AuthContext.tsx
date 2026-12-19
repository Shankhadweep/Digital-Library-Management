import React, { createContext, useContext, useState, useEffect } from 'react';
import { setAuthToken, clearAuthToken, apiClient, getActiveAuthToken } from '../api/client';
import { studentService } from '../api/studentService';
import { borrowRequestStore } from '../api/borrowRequestStore';
import { transactionStore } from '../api/transactionStore';
import { Student } from '../types';

export type UserRole = 'ADMIN' | 'STUDENT' | 'GUEST';

interface AuthMeResponse {
  username: string;
  role: 'ADMIN' | 'STUDENT';
  sourceEntityId?: number | null;
}

interface AuthContextType {
  isAuthenticated: boolean;
  username: string | null;
  role: UserRole;
  studentId: number | null;
  studentProfile: Student | null;
  isLoginOpen: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  login: (user: string, pass: string, role: UserRole, studentId?: number) => Promise<void>;
  loginDemoAdmin: () => Promise<void>;
  loginDemoStudent: () => Promise<void>;
  logout: () => void;
  setRole: (role: UserRole) => void;
  fetchStudentProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getStoredAuth = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem(key);
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [username, setUsername] = useState<string | null>(() => getStoredAuth('lib_auth_user'));
  const [role, setRoleState] = useState<UserRole>(() => (getStoredAuth('lib_user_role') as UserRole) || 'GUEST');
  const [studentId, setStudentId] = useState<number | null>(() => {
    const saved = getStoredAuth('lib_student_id');
    return saved ? parseInt(saved, 10) : null;
  });
  const [studentProfile, setStudentProfile] = useState<Student | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);

  const openLoginModal = () => setIsLoginOpen(true);
  const closeLoginModal = () => setIsLoginOpen(false);

  const isAuthenticated = !!username && role !== 'GUEST';

  const setRole = (newRole: UserRole) => {
    setRoleState(newRole);
    sessionStorage.setItem('lib_user_role', newRole);
    localStorage.removeItem('lib_user_role');
  };

  const fetchStudentProfile = async () => {
    if (role === 'STUDENT') {
      try {
        const profile = await studentService.getCurrentStudentDetails();
        setStudentProfile(profile);
        if (profile?.id) {
          setStudentId(profile.id);
          sessionStorage.setItem('lib_student_id', profile.id.toString());
          localStorage.removeItem('lib_student_id');
        }
      } catch (err) {
        console.warn('Could not auto-fetch student profile from context', err);
      }
    }
  };

  const login = async (user: string, pass: string, userRole: UserRole) => {
    const trimmedUser = user.trim();
    const trimmedPass = pass.trim();
    const testToken = 'Basic ' + btoa(`${trimmedUser}:${trimmedPass}`);

    // Verify credentials AND authoritative backend role via /auth/me
    let me: AuthMeResponse;
    try {
      const response = await apiClient.get<AuthMeResponse>('/auth/me', {
        headers: {
          Authorization: testToken,
        },
      });
      me = response.data;
    } catch {
      throw new Error('Invalid username or password. Please verify your credentials.');
    }

    if (userRole !== 'GUEST' && me.role !== userRole) {
      const expectedMode = me.role === 'ADMIN' ? 'Admin' : 'Student';
      throw new Error(
        `This account has ${me.role} privileges. Please select ${expectedMode} mode to sign in.`
      );
    }

    // Isolate previous session caches cleanly before switching user/role
    borrowRequestStore.clearAll();
    transactionStore.clearAll();

    // Credentials and role verified - store token and authoritative role in tab-scoped sessionStorage
    setAuthToken(trimmedUser, trimmedPass);
    setUsername(me.username || trimmedUser);
    setRole(me.role);
    setStudentId(null);
    setStudentProfile(null);
    sessionStorage.removeItem('lib_student_id');
    localStorage.removeItem('lib_student_id');

    if (me.role === 'STUDENT') {
      if (me.sourceEntityId) {
        setStudentId(me.sourceEntityId);
        sessionStorage.setItem('lib_student_id', me.sourceEntityId.toString());
      }
      try {
        const profileResponse = await apiClient.get<Student>('/students/details', {
          headers: {
            Authorization: testToken,
          },
        });
        const profile = profileResponse.data;
        if (profile) {
          setStudentProfile(profile);
          if (profile.id) {
            setStudentId(profile.id);
            sessionStorage.setItem('lib_student_id', profile.id.toString());
          }
        }
      } catch (err) {
        console.warn('Could not fetch student details after login', err);
      }
    }

    // Sync requests and transactions strictly for the newly authenticated session
    borrowRequestStore.syncWithBackend();
    transactionStore.syncWithBackend();
  };

  const loginDemoAdmin = async () => {
    await login('admin', 'admin123', 'ADMIN');
  };

  const loginDemoStudent = async () => {
    await login('alice', 'admin123', 'STUDENT');
  };

  const logout = () => {
    clearAuthToken();
    borrowRequestStore.clearAll();
    transactionStore.clearAll();
    setUsername(null);
    setRoleState('GUEST');
    setStudentId(null);
    setStudentProfile(null);
  };

  // On mount/reload, verify existing tab session against backend authority
  useEffect(() => {
    const token = getActiveAuthToken();
    if (!token || !username) return;

    apiClient
      .get<AuthMeResponse>('/auth/me')
      .then((res) => {
        const me = res.data;
        if (me.role !== role) {
          setRole(me.role);
        }
        if (me.role === 'ADMIN') {
          setStudentId(null);
          setStudentProfile(null);
          sessionStorage.removeItem('lib_student_id');
        } else if (me.role === 'STUDENT') {
          if (me.sourceEntityId) {
            setStudentId(me.sourceEntityId);
            sessionStorage.setItem('lib_student_id', me.sourceEntityId.toString());
          }
          fetchStudentProfile();
        }
        borrowRequestStore.syncWithBackend();
        transactionStore.syncWithBackend();
      })
      .catch(() => {
        // Token expired or invalid -> reset to clean guest state
        logout();
      });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        username,
        role,
        studentId,
        studentProfile,
        isLoginOpen,
        openLoginModal,
        closeLoginModal,
        login,
        loginDemoAdmin,
        loginDemoStudent,
        logout,
        setRole,
        fetchStudentProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
