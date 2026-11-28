import { apiClient } from './client';
import { ListTransactionFilter, Transaction } from '../types';

export const transactionService = {
  // POST /transactions/issue?student-id={studentId}&book-id={bookId} (Student authority)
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

  // POST /transactions/return?student-id={studentId}&book-id={bookId} (Student authority)
  returnBook: async (studentId: number, bookId: number): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/return', null, {
      params: {
        'student-id': studentId,
        'book-id': bookId,
      },
    });
    return response.data;
  },

  // GET /transactions/all (Admin authority - note: returns empty array or null from backend stub)
  getAllTransactions: async (filter?: ListTransactionFilter): Promise<Transaction[]> => {
    try {
      // Backend expects @RequestBody ListTransactionDTO on GET endpoint.
      // Some browsers strip bodies on GET, so we send it via config.data
      const response = await apiClient.request<Transaction[]>({
        url: '/transactions/all',
        method: 'GET',
        data: filter || {},
      });
      return response.data || [];
    } catch {
      return [];
    }
  },

  // GET /transactions?startDate={start}&endDate={end} (Student authority)
  getStudentTransactions: async (startDate: number, endDate: number): Promise<Transaction[]> => {
    try {
      const response = await apiClient.get<Transaction[]>('/transactions', {
        params: {
          startDate,
          endDate,
        },
      });
      return response.data || [];
    } catch {
      return [];
    }
  },
};
