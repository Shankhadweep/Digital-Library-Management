import { apiClient } from './client';
import { Book, CreateBookPayload, Genre } from '../types';

export const bookService = {
  // GET /books/all
  getAllBooks: async (): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/all');
    return response.data;
  },

  // GET /books/genres
  getDistinctGenres: async (): Promise<string[]> => {
    try {
      const response = await apiClient.get<string[]>('/books/genres');
      return response.data || [];
    } catch {
      return [];
    }
  },

  // GET /books/find-by-name?name={name}
  findByName: async (name: string): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/find-by-name', {
      params: { name },
    });
    return response.data;
  },

  // GET /books/find-by-genre?genre={genre}
  findByGenre: async (genre: Genre): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/find-by-genre', {
      params: { genre },
    });
    return response.data;
  },

  // POST /books (Admin only)
  createBook: async (payload: CreateBookPayload): Promise<Book> => {
    const response = await apiClient.post<Book>('/books', payload);
    return response.data;
  },

  // POST /books/bulk (Admin only)
  createBooksBulk: async (payload: CreateBookPayload[]): Promise<Book[]> => {
    const response = await apiClient.post<Book[]>('/books/bulk', payload);
    return response.data;
  },
};
