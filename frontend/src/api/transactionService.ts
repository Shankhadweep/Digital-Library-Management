import { apiClient } from './client';
import { Transaction } from '../types';

export const transactionService = {
  // POST /transactions/issue?student-id={studentId}&book-id={bookId}
  issueBook: async (studentId: number, bookId: number): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/issue', null, {
      params: {
        'student-id': studentId,
        'book-id': bookId,
      },
    });
    return response.data;
  },

  // POST /transactions/issue-next-available?student-id={studentId}&book-name={bookName}
  issueNextAvailableCopy: async (studentId: number, bookName: string): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/issue-next-available', null, {
      params: {
        'student-id': studentId,
        'book-name': bookName,
      },
    });
    return response.data;
  },

  // POST /transactions/return?student-id={studentId}&book-id={bookId}
  returnBook: async (studentId: number, bookId: number): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/return', null, {
      params: {
        'student-id': studentId,
        'book-id': bookId,
      },
    });
    return response.data;
  },

  // GET /transactions (Returns all transactions for ADMIN, or own transactions for STUDENT)
  getTransactions: async (): Promise<Transaction[]> => {
    const response = await apiClient.get<Transaction[]>('/transactions');
    return Array.isArray(response.data) ? response.data : [];
  },

  // GET /transactions/all (Admin authority)
  getAllTransactions: async (): Promise<Transaction[]> => {
    try {
      const response = await apiClient.get<Transaction[]>('/transactions/all');
      return Array.isArray(response.data) ? response.data : [];
    } catch {
      return [];
    }
  },

  // GET /transactions?startDate={start}&endDate={end}
  getStudentTransactions: async (startDate: number, endDate: number): Promise<Transaction[]> => {
    try {
      const response = await apiClient.get<Transaction[]>('/transactions', {
        params: {
          startDate,
          endDate,
        },
      });
      return Array.isArray(response.data) ? response.data : [];
    } catch {
      return [];
    }
  },
};
