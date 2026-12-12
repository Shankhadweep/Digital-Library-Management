import { apiClient } from './client';
import { Book, CreateBookPayload, Genre } from '../types';

const coverCache = new Map<string, string | null>();
const coverInFlight = new Map<string, Promise<string | null>>();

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

  // GET /books/cover?title=...&author=... (Open Library cached cover URL)
  getBookCover: async (title: string, author?: string): Promise<string | null> => {
    const normTitle = (title || '').trim();
    const normAuthor = (author || '').trim();
    if (!normTitle) return null;

    const key = `${normTitle.toLowerCase()}||${normAuthor.toLowerCase()}`;
    if (coverCache.has(key)) {
      return coverCache.get(key) ?? null;
    }
    const existingPromise = coverInFlight.get(key);
    if (existingPromise) {
      return existingPromise;
    }

    const req = apiClient
      .get<{ coverUrl?: string }>('/books/cover', {
        params: { title: normTitle, author: normAuthor || undefined },
      })
      .then((res) => {
        const url = res.data?.coverUrl || null;
        coverCache.set(key, url);
        coverInFlight.delete(key);
        return url;
      })
      .catch(() => {
        coverInFlight.delete(key);
        return null;
      });

    coverInFlight.set(key, req);
    return req;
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

  // DELETE /books/{bookId} (Admin only)
  deleteBook: async (bookId: number): Promise<void> => {
    await apiClient.delete(`/books/${bookId}`);
  },

  // DELETE /books/by-title?name={name} (Admin only)
  deleteBooksByTitle: async (name: string): Promise<{ deletedCount: number }> => {
    const response = await apiClient.delete<{ deletedCount: number }>('/books/by-title', {
      params: { name },
    });
    return response.data;
  },
};
