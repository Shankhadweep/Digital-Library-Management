export type Genre =
  | 'SCIENCE'
  | 'FICTIONAL'
  | 'NON_FICTIONAL'
  | 'FANTASY'
  | 'MYSTERY'
  | 'HISTORY'
  | 'BIOGRAPHY'
  | 'TECHNOLOGY'
  | 'PHILOSOPHY'
  | (string & {});

export type Department =
  | 'COMPUTER_SCIENCE'
  | 'MECHANICAL'
  | 'ELECTRICAL'
  | 'CIVIL'
  | 'ELECTRONICS'
  | 'CHEMICAL'
  | 'PHYSICS'
  | 'MATHEMATICS'
  | 'BIOTECHNOLOGY'
  | 'DATA_SCIENCE'
  | 'AEROSPACE'
  | 'BUSINESS'
  | (string & {});

export type TransactionType = 'ISSUE' | 'RETURN' | 'BORROW_REQUEST' | 'RETURN_REQUEST';
export type TransactionStatus =
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface Author {
  id: number;
  name: string;
  email?: string | null;
  country?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Student {
  id: number;
  name: string;
  department: Department;
  rollNumber: string;
  email: string;
  country?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Book {
  id: number;
  name: string;
  genre: Genre;
  isAvailable: boolean;
  issueCount: number;
  createdAt: string;
  updatedAt: string;
  student: Student | null;
  author: Author;
}

export interface Transaction {
  id?: number;
  externalTxnId?: string;
  transactionStatus?: TransactionStatus;
  transactionType?: TransactionType;
  fine?: number;
  createdAt?: string;
  updatedAt?: string;
  dateIssued?: string;
  student?: Student;
  book?: Book;
}

export interface CreateBookPayload {
  name: string;
  genre: Genre;
  isAvailable?: boolean;
  authorName: string;
  authorEmail?: string;
  authorCountry?: string;
}

export interface CreateStudentPayload {
  name: string;
  department: Department;
  rollNumber: string;
  email: string;
  country?: string;
  username: string;
  password: string;
}

export interface CreateAdminPayload {
  name: string;
  username?: string;
  password?: string;
}

export interface ListTransactionFilter {
  startDate?: number;
  endDate?: number;
  bookId?: number;
  studentId?: number;
  status?: TransactionStatus;
  transactionType?: TransactionType;
}

export interface UserSession {
  username: string;
  role: 'ADMIN' | 'STUDENT' | 'GUEST';
  studentId?: number;
  studentDetails?: Student;
}
