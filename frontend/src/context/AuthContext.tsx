import React, { createContext, useContext, useState, useEffect } from 'react';
import { setAuthToken, clearAuthToken, apiClient } from '../api/client';
import { studentService } from '../api/studentService';
import { Student } from '../types';

export type UserRole = 'ADMIN' | 'STUDENT' | 'GUEST';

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

  const login = async (user: string, pass: string, userRole: UserRole, customStudentId?: number) => {
    const trimmedUser = user.trim();
    const trimmedPass = pass.trim();
    const testToken = 'Basic ' + btoa(`${trimmedUser}:${trimmedPass}`);

    // Verify credentials against backend before persisting to state or sessionStorage
    try {
      await apiClient.get('/students/all', {
        headers: {
          Authorization: testToken,
        },
      });
    } catch {
      throw new Error('Invalid username or password. Please verify your credentials.');
    }

    // Credentials verified successfully - store token and clear any previous user state immediately
    setAuthToken(trimmedUser, trimmedPass);
    setUsername(trimmedUser);
    setRole(userRole);
    setStudentId(null);
    setStudentProfile(null);
    sessionStorage.removeItem('lib_student_id');
    localStorage.removeItem('lib_student_id');

    if (userRole === 'STUDENT') {
      try {
        // Fetch details of the currently authenticated student directly with the fresh token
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
        console.warn('Could not fetch student details after login, falling back to student list lookup', err);
        // Fallback: look up in all students by username or rollNumber/name
        try {
          const listResponse = await apiClient.get<Student[]>('/students/all', {
            headers: {
              Authorization: testToken,
            },
          });
          const studentList = listResponse.data || [];
          const matchedStudent = studentList.find(
            (s) =>
              (s.email && s.email.toLowerCase().includes(trimmedUser.toLowerCase())) ||
              (s.rollNumber && s.rollNumber.toLowerCase() === trimmedUser.toLowerCase()) ||
              (s.name && s.name.toLowerCase() === trimmedUser.toLowerCase())
          );
          if (matchedStudent) {
            setStudentProfile(matchedStudent);
            setStudentId(matchedStudent.id);
            sessionStorage.setItem('lib_student_id', matchedStudent.id.toString());
          } else if (customStudentId) {
            const fallbackProfile = studentList.find((s) => s.id === customStudentId);
            if (fallbackProfile) {
              setStudentProfile(fallbackProfile);
              setStudentId(fallbackProfile.id);
              sessionStorage.setItem('lib_student_id', fallbackProfile.id.toString());
            }
          }
        } catch {
          // Ignore fallback errors
        }
      }
    }
  };

  const loginDemoAdmin = async () => {
    await login('admin', 'admin123', 'ADMIN');
  };

  const loginDemoStudent = async () => {
    await login('alice', 'admin123', 'STUDENT', 1);
  };

  const logout = () => {
    clearAuthToken();
    setUsername(null);
    setRoleState('GUEST');
    setStudentId(null);
    setStudentProfile(null);
  };

  useEffect(() => {
    if (username && role === 'STUDENT') {
      fetchStudentProfile();
    }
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
