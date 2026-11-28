import { apiClient } from './client';
import { CreateStudentPayload, Student } from '../types';

export const studentService = {
  // POST /students (Public Registration)
  registerStudent: async (payload: CreateStudentPayload): Promise<Student> => {
    const response = await apiClient.post<Student>('/students', payload);
    return response.data;
  },

  // GET /students/departments (List all unique departments)
  getDistinctDepartments: async (): Promise<string[]> => {
    try {
      const response = await apiClient.get<string[]>('/students/departments');
      return response.data || [];
    } catch {
      return [];
    }
  },

  // GET /students/all (List all registered students)
  getAllStudents: async (): Promise<Student[]> => {
    const response = await apiClient.get<Student[]>('/students/all');
    return response.data || [];
  },

  // GET /students/{studentId} (Admin or Student)
  getStudentById: async (studentId: number): Promise<Student> => {
    const response = await apiClient.get<Student>(`/students/${studentId}`);
    return response.data;
  },

  // GET /students/details (Logged-in Student)
  getCurrentStudentDetails: async (): Promise<Student> => {
    const response = await apiClient.get<Student>('/students/details');
    return response.data;
  },
};
