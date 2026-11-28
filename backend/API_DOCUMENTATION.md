# 📚 Digital Library API Documentation

This document provides a comprehensive, field-by-field specification for all backend REST API endpoints in the **Digital Library Management System**. Every endpoint listed here has been verified and tested against the live backend server.

---

## 📋 Table of Contents
1. [General Information & Setup](#1-general-information--setup)
2. [Authentication & Authorization](#2-authentication--authorization)
3. [Global Enums & Data Types](#3-global-enums--data-types)
4. [Books API](#4-books-api)
   - [Get All Books](#41-get-all-books)
   - [Search Books by Name](#42-search-books-by-name)
   - [Filter Books by Genre](#43-filter-books-by-genre)
   - [Add New Book](#44-add-new-book)
5. [Students API](#5-students-api)
   - [Register Student](#51-register-new-student)
   - [Get Student by ID](#52-get-student-by-id)
   - [Get Current Logged-in Student](#53-get-current-logged-in-student)
6. [Admin API](#6-admin-api)
   - [Create New Admin](#61-create-new-admin)
7. [Transactions API](#7-transactions-api)
   - [Issue Book](#71-issue-book)
   - [Return Book](#72-return-book)
   - [Get All Transactions (Admin)](#73-get-all-transactions-admin)
   - [Get Transactions (Student)](#74-get-transactions-student)
8. [Frontend Integration Guide (TypeScript & Axios)](#8-frontend-integration-guide-typescript--axios)
9. [Known Backend Behaviors & Integration Notes](#9-known-backend-behaviors--integration-notes)

---

## 1. General Information & Setup

- **Base URL**: `http://localhost:8081`
- **Default Headers**:
  - `Content-Type: application/json`
  - `Accept: application/json`
- **Response Format**: All successful responses return JSON (except transaction issue/return which return UUID strings, or stub endpoints returning empty 200).
- **Date Format**: ISO-8601 string (e.g., `"2026-09-26T10:49:30.237+00:00"`)

---

## 2. Authentication & Authorization

The backend uses **HTTP Basic Authentication** enforced via Spring Security.

### Headers Format
```http
Authorization: Basic <base64-encoded-credentials>
```
*Example*: For `admin:admin123`, Base64 is `YWRtaW46YWRtaW4xMjM=`, so header is:
```http
Authorization: Basic YWRtaW46YWRtaW4xMjM=
```

### Roles & Authorities
| Role Authority | Description |
| :--- | :--- |
| `ADMIN` | Can manage books, create other admins, and view all transactions. |
| `STUDENT` | Can view books, view their own profile, issue and return books, and view their transactions. |

### Pre-Configured Test Credentials
- **Username**: `admin`
- **Password**: `admin123`
- **Granted Authorities**: `ADMIN`, `STUDENT` (Full access for testing)

---

## 3. Global Enums & Data Types

Ensure that values passed in request bodies or query params match these enum strings **exactly** (case-sensitive).

### Genre (`models.Genre`)
- `FICTIONAL`
- `NON_FICTIONAL`
- `SCIENCE`

### Department (`models.Department`)
- `COMPUTER_SCIENCE`
- `MECHANICAL`
- `ELECTRICAL`
- `CIVIL`
- `ELECTRONICS`
- `CHEMICAL`
- `PHYSICS`

### TransactionType (`models.TransactionType`)
- `ISSUE`
- `RETURN`

### TransactionStatus (`models.TransactionStatus`)
- `PENDING`
- `SUCCESS`
- `FAILED`

---

## 4. Books API

Base Path: `/books`

### 4.1. Get All Books
Retrieves a complete list of all books in the library along with nested author information.

- **HTTP Method**: `GET`
- **Path**: `/books/all`
- **Access**: `ADMIN` or `STUDENT` (Authenticated)
- **Query Parameters**: None
- **Request Body**: None

#### Sample Request
```bash
curl -X GET http://localhost:8081/books/all \
  -u admin:admin123
```

#### Success Response (`200 OK`)
```json
[
  {
    "id": 1,
    "name": "Effective Java",
    "genre": "SCIENCE",
    "isAvailable": true,
    "issueCount": 0,
    "createdAt": "2026-09-26T10:38:30.172+00:00",
    "updatedAt": "2026-09-26T10:38:30.172+00:00",
    "student": null,
    "author": {
      "id": 1,
      "name": "Joshua Bloch",
      "email": "joshua@bloch.com",
      "country": "USA",
      "createdAt": "2026-09-26T10:38:30.126+00:00",
      "updatedAt": "2026-09-26T10:38:30.126+00:00"
    }
  }
]
```

#### Error Responses
- `401 Unauthorized`: Missing or invalid credentials.

---

### 4.2. Search Books by Name
Searches for books with an exact match on book name.

- **HTTP Method**: `GET`
- **Path**: `/books/find-by-name`
- **Access**: `ADMIN` or `STUDENT` (Authenticated)
- **Query Parameters**:
  - `name` (string, **required**): Name of the book to search.

#### Sample Request
```bash
curl -X GET "http://localhost:8081/books/find-by-name?name=Effective%20Java" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
Returns an array of matching books:
```json
[
  {
    "id": 1,
    "name": "Effective Java",
    "genre": "SCIENCE",
    "isAvailable": true,
    "issueCount": 0,
    "createdAt": "2026-09-26T10:38:30.172+00:00",
    "updatedAt": "2026-09-26T10:38:30.172+00:00",
    "student": null,
    "author": {
      "id": 1,
      "name": "Joshua Bloch",
      "email": "joshua@bloch.com",
      "country": "USA",
      "createdAt": "2026-09-26T10:38:30.126+00:00",
      "updatedAt": "2026-09-26T10:38:30.126+00:00"
    }
  }
]
```
*Note*: If no book matches the name, it returns an empty array `[]` with status `200 OK`.

#### Error Responses
- `400 Bad Request`: If `name` query param is missing.
  ```json
  {
    "timestamp": "2026-10-03T05:41:32.393+00:00",
    "status": 400,
    "error": "Bad Request",
    "path": "/books/find-by-name"
  }
  ```
- `401 Unauthorized`: Missing or invalid credentials.

---

### 4.3. Filter Books by Genre
Retrieves books belonging to a specific genre.

- **HTTP Method**: `GET`
- **Path**: `/books/find-by-genre`
- **Access**: `ADMIN` or `STUDENT` (Authenticated)
- **Query Parameters**:
  - `genre` (string, **required**): One of `FICTIONAL`, `NON_FICTIONAL`, or `SCIENCE`.

#### Sample Request
```bash
curl -X GET "http://localhost:8081/books/find-by-genre?genre=FICTIONAL" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
```json
[
  {
    "id": 2,
    "name": "To Kill a Mockingbird",
    "genre": "FICTIONAL",
    "isAvailable": true,
    "issueCount": 0,
    "createdAt": "2026-09-26T10:49:30.237+00:00",
    "updatedAt": "2026-09-26T10:49:30.237+00:00",
    "student": null,
    "author": {
      "id": 2,
      "name": "Harper Lee",
      "email": "harper.lee@classicbooks.com",
      "country": "USA",
      "createdAt": "2026-09-26T10:49:30.227+00:00",
      "updatedAt": "2026-09-26T10:49:30.227+00:00"
    }
  }
]
```

#### Error Responses
- `400 Bad Request`: Missing `genre` parameter.
- `500 Internal Server Error`: Invalid genre value provided (e.g., `genre=FANTASY` triggers enum conversion error).

---

### 4.4. Add New Book
Creates a new book. If the author specified by `authorEmail` already exists in the database, the book is linked to the existing author; otherwise, a new author is created automatically.

- **HTTP Method**: `POST`
- **Path**: `/books`
- **Access**: `ADMIN` only
- **Headers**:
  - `Content-Type: application/json`
  - `Authorization: Basic <admin-credentials>`
- **Request Body**:
  | Field | Type | Required | Description |
  | :--- | :--- | :--- | :--- |
  | `name` | string | Yes | Name of the book (cannot be blank) |
  | `genre` | string | Yes | Genre enum: `FICTIONAL`, `NON_FICTIONAL`, `SCIENCE` |
  | `isAvailable` | boolean | No | Availability status (defaults to `true`) |
  | `authorName` | string | Yes | Author's full name |
  | `authorEmail` | string | Yes | Author's valid email address |
  | `authorCountry` | string | No | Author's country |

#### Sample Request
```bash
curl -X POST http://localhost:8081/books \
  -u admin:admin123 \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Design Patterns",
    "genre": "SCIENCE",
    "isAvailable": true,
    "authorName": "Erich Gamma",
    "authorEmail": "gamma@gangoffour.org",
    "authorCountry": "Switzerland"
  }'
```

#### Success Response (`200 OK`)
```json
{
  "id": 52,
  "name": "Design Patterns",
  "genre": "SCIENCE",
  "isAvailable": true,
  "issueCount": 0,
  "createdAt": "2026-10-03T05:42:58.244+00:00",
  "updatedAt": "2026-10-03T05:42:58.244+00:00",
  "student": null,
  "author": {
    "id": 45,
    "name": "Erich Gamma",
    "email": "gamma@gangoffour.org",
    "country": "Switzerland",
    "createdAt": "2026-10-03T05:42:58.171+00:00",
    "updatedAt": "2026-10-03T05:42:58.171+00:00"
  }
}
```

#### Error Responses
- `400 Bad Request`: Validation failure (blank book name, invalid email, or missing genre).
- `401 Unauthorized`: Missing or incorrect credentials.
- `403 Forbidden`: Authenticated user does not have `ADMIN` authority.

---

## 5. Students API

Base Path: `/students`

### 5.1. Register New Student
Registers a new student account in the library system.

- **HTTP Method**: `POST`
- **Path**: `/students`
- **Access**: Public (`permitAll()`)
- **Headers**:
  - `Content-Type: application/json`
- **Request Body**:
  | Field | Type | Required | Description |
  | :--- | :--- | :--- | :--- |
  | `name` | string | Yes | Full name of the student |
  | `department` | string | Yes | Department enum (e.g., `COMPUTER_SCIENCE`, `ELECTRICAL`) |
  | `rollNumber` | string | Yes | Unique student roll number |
  | `email` | string | Yes | Unique valid email address |
  | `country` | string | No | Country of residence |
  | `username` | string | Yes | Unique login username |
  | `password` | string | Yes | Account password |

#### Sample Request Body
```json
{
  "name": "Alice Wonderland",
  "department": "COMPUTER_SCIENCE",
  "rollNumber": "CS2026-001",
  "email": "alice.w@university.edu",
  "country": "India",
  "username": "alicew",
  "password": "SecurePassword123!"
}
```

#### Success Response (`200 OK`)
```json
{
  "id": 7,
  "name": "Alice Wonderland",
  "department": "COMPUTER_SCIENCE",
  "rollNumber": "CS2026-001",
  "email": "alice.w@university.edu",
  "country": "India",
  "createdAt": "2026-10-03T05:45:00.000+00:00",
  "updatedAt": "2026-10-03T05:45:00.000+00:00"
}
```

#### Error Responses
- `400 Bad Request`: Validation error if required fields are missing or email format is invalid.
- `500 Internal Server Error`: 
  - If roll number or email is already registered (`DataIntegrityViolationException`).
  - If Redis service is unreachable when caching student data (see [Section 9](#9-known-backend-behaviors--integration-notes)).

---

### 5.2. Get Student by ID
Retrieves student profile information by their numeric database ID.

- **HTTP Method**: `GET`
- **Path**: `/students/{studentId}`
- **Access**: `ADMIN` or `STUDENT` (Authenticated)
- **Path Parameters**:
  - `studentId` (integer, **required**): Database ID of the student.

#### Sample Request
```bash
curl -X GET http://localhost:8081/students/1 \
  -u admin:admin123
```

#### Success Response (`200 OK`)
```json
{
  "id": 1,
  "name": "Alice",
  "department": "COMPUTER_SCIENCE",
  "rollNumber": "CS101",
  "email": "alice@test.com",
  "country": "India",
  "createdAt": "2026-09-26T10:31:30.166+00:00",
  "updatedAt": "2026-09-26T10:31:30.166+00:00"
}
```

#### Error Responses
- `401 Unauthorized`: Not authenticated.
- `500 Internal Server Error`: When Redis is unreachable for cache lookup (see [Section 9](#9-known-backend-behaviors--integration-notes)).

---

### 5.3. Get Current Logged-in Student
Retrieves the profile of the student currently authenticated via Basic Auth. The backend inspects the security context principal to find the corresponding student record.

- **HTTP Method**: `GET`
- **Path**: `/students/details`
- **Access**: `STUDENT` authority
- **Headers**:
  - `Authorization: Basic <student-credentials>`

#### Sample Request
```bash
curl -X GET http://localhost:8081/students/details \
  -u admin:admin123
```

#### Success Response (`200 OK`)
```json
{
  "id": 1,
  "name": "Alice",
  "department": "COMPUTER_SCIENCE",
  "rollNumber": "CS101",
  "email": "alice@test.com",
  "country": "India",
  "createdAt": "2026-09-26T10:31:30.166+00:00",
  "updatedAt": "2026-09-26T10:31:30.166+00:00"
}
```

---

## 6. Admin API

Base Path: `/admin`

### 6.1. Create New Admin
Creates a new administrator account in the system.

- **HTTP Method**: `POST`
- **Path**: `/admin`
- **Access**: `ADMIN` only
- **Headers**:
  - `Content-Type: application/json`
  - `Authorization: Basic <admin-credentials>`
- **Request Body**:
  | Field | Type | Required | Description |
  | :--- | :--- | :--- | :--- |
  | `name` | string | Yes | Administrator's display name |
  | `username` | string | No | Username for login |
  | `password` | string | No | Password for login |

#### Sample Request
```bash
curl -X POST http://localhost:8081/admin \
  -u admin:admin123 \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Operations Admin",
    "username": "ops_admin",
    "password": "opsPassword123!"
  }'
```

#### Success Response (`200 OK`)
```json
{
  "id": 2,
  "name": "Operations Admin"
}
```

#### Error Responses
- `400 Bad Request`: If `name` is blank.
- `401 Unauthorized`: Not authenticated.
- `403 Forbidden`: Authenticated user is not an `ADMIN`.

---

## 7. Transactions API

Base Path: `/transactions`

### 7.1. Issue Book
Issues a book to a student.
- Checks if the book is available.
- Checks if the student exists.
- Enforces issuance limit: maximum 3 books per student (`books.issue.max-allowed=3`).
- Updates the book's availability to `false` and increments its `issueCount`.
- Records transaction with status `SUCCESS`.

- **HTTP Method**: `POST`
- **Path**: `/transactions/issue`
- **Access**: `STUDENT` authority
- **Query Parameters**:
  - `student-id` (integer, **required**): ID of the student.
  - `book-id` (integer, **required**): ID of the book to issue.

#### Sample Request
```bash
curl -X POST "http://localhost:8081/transactions/issue?student-id=1&book-id=1" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
Returns the transaction external UUID string (plain text):
```text
3fa85f64-5717-4562-b3fc-2c963f66afa6
```

#### Error / Validation Responses
- `500 Internal Server Error` (ValidationException):
  - `"book is not available to issue"` (if book is already issued to someone else).
  - `"student id is invalid"` (if student does not exist).
  - `"student has issued more books than max allowed"` (if student already holds 3 books).
- `401 Unauthorized`: Missing or invalid credentials.

---

### 7.2. Issue Next Available Copy of Book
Dynamically locates and issues the next free available copy of a book title to a student.
- Queries all copies matching `book-name`.
- Finds the first copy where `isAvailable = true` and `student = null` (ordered by copy ID ascending).
- Validates the student's maximum allowed books limit.
- Issues that copy and increments its `issueCount`.
- Returns the transaction external UUID string.

- **HTTP Method**: `POST`
- **Path**: `/transactions/issue-next-available`
- **Access**: `STUDENT` or `ADMIN` authority
- **Query Parameters**:
  - `student-id` (integer, **required**): ID of the student.
  - `book-name` (string, **required**): Title/Name of the book.

#### Sample Request
```bash
curl -X POST "http://localhost:8081/transactions/issue-next-available?student-id=1&book-name=Effective%20Java" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
Returns the transaction external UUID string (plain text):
```text
3fa85f64-5717-4562-b3fc-2c963f66afa6
```

#### Error Responses
- `500 Internal Server Error` (ValidationException):
  - `"All copies of '<book-name>' are currently issued. No free copy is available."`
  - `"No book found with name: <book-name>"`
  - `"student has issued more books than max allowed"`

---

### 7.3. Return Book
Returns a previously issued book.
- Verifies that the book is currently assigned to the requesting student.
- Computes fine if returned beyond threshold:
  - Allowed duration: 15 days (`books.issue.duration=15`).
  - Fine rate: 2 currency units per day overdue (`books.fine.per-day=2`).
- Resets book availability to `true` and student link to `null`.
- Creates a `RETURN` transaction with computed fine.

- **HTTP Method**: `POST`
- **Path**: `/transactions/return`
- **Access**: `STUDENT` authority
- **Query Parameters**:
  - `student-id` (integer, **required**): ID of the student.
  - `book-id` (integer, **required**): ID of the book to return.

#### Sample Request
```bash
curl -X POST "http://localhost:8081/transactions/return?student-id=1&book-id=1" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
Returns `200 OK` (plain text response with transaction UUID or empty content).

#### Error Responses
- `500 Internal Server Error` (ValidationException):
  - `"book is not issued to the student"` (if book is not held by this student).
- `401 Unauthorized`: Missing or invalid credentials.

---

### 7.3. Get All Transactions (Admin)
Retrieves transaction history with optional filters (Admin view).

- **HTTP Method**: `GET`
- **Path**: `/transactions/all`
- **Access**: `ADMIN` only
- **Headers**:
  - `Authorization: Basic <admin-credentials>`
- **Request Body / Filter DTO** (`ListTransactionDTO`):
  | Field | Type | Description |
  | :--- | :--- | :--- |
  | `startDate` | long (epoch timestamp) | Filter transactions from this date |
  | `endDate` | long (epoch timestamp) | Filter transactions until this date |
  | `bookId` | integer | Filter by specific book ID |
  | `studentId` | integer | Filter by specific student ID |
  | `status` | string | `SUCCESS`, `FAILED`, or `PENDING` |
  | `transactionType` | string | `ISSUE` or `RETURN` |

> ⚠️ **Note for Frontend Developer**:
> This endpoint in the current backend controller is a stub that returns `200 OK` with an empty body (`null`). Prepare the frontend to consume an array of Transaction objects when backend service implementation is finalized.

---

### 7.4. Get Transactions (Student)
Retrieves the logged-in student's transaction history between two dates.

- **HTTP Method**: `GET`
- **Path**: `/transactions`
- **Access**: `STUDENT` authority
- **Query Parameters**:
  - `startDate` (long, **required**): Epoch timestamp in milliseconds.
  - `endDate` (long, **required**): Epoch timestamp in milliseconds.

#### Sample Request
```bash
curl -X GET "http://localhost:8081/transactions?startDate=1700000000000&endDate=1735689600000" \
  -u admin:admin123
```

#### Success Response (`200 OK`)
Returns `200 OK` (currently returns empty body `null`).

#### Error Responses
- `400 Bad Request`: Missing `startDate` or `endDate` query parameters.
- `401 Unauthorized`: Not authenticated.

---

## 8. Frontend Integration Guide (TypeScript & Axios)

Here is a ready-to-copy client setup for React, Vue, Next.js, or Angular applications.

### 8.1. API Client Setup (`apiClient.ts`)
```typescript
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Helper function to set Basic Auth credentials
export const setAuthCredentials = (username: string, password: string) => {
  const token = btoa(`${username}:${password}`);
  apiClient.defaults.headers.common['Authorization'] = `Basic ${token}`;
};

// Clear credentials on logout
export const clearAuthCredentials = () => {
  delete apiClient.defaults.headers.common['Authorization'];
};
```

### 8.2. TypeScript Interfaces (`types.ts`)
```typescript
export type Genre = 'FICTIONAL' | 'NON_FICTIONAL' | 'SCIENCE';

export type Department =
  | 'COMPUTER_SCIENCE'
  | 'MECHANICAL'
  | 'ELECTRICAL'
  | 'CIVIL'
  | 'ELECTRONICS'
  | 'CHEMICAL'
  | 'PHYSICS';

export interface Author {
  id: number;
  name: string;
  email: string;
  country?: string;
  createdAt: string;
  updatedAt: string;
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

export interface Student {
  id: number;
  name: string;
  department: Department;
  rollNumber: string;
  email: string;
  country?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookPayload {
  name: string;
  genre: Genre;
  isAvailable?: boolean;
  authorName: string;
  authorEmail: string;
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
```

### 8.3. Service Functions Example (`bookService.ts`)
```typescript
import { apiClient } from './apiClient';
import { Book, CreateBookPayload, Genre } from './types';

export const BookService = {
  // Fetch all books
  getAllBooks: async (): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/all');
    return response.data;
  },

  // Search books by name
  findByName: async (name: string): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/find-by-name', {
      params: { name },
    });
    return response.data;
  },

  // Filter books by genre
  findByGenre: async (genre: Genre): Promise<Book[]> => {
    const response = await apiClient.get<Book[]>('/books/find-by-genre', {
      params: { genre },
    });
    return response.data;
  },

  // Add new book (Admin only)
  createBook: async (payload: CreateBookPayload): Promise<Book> => {
    const response = await apiClient.post<Book>('/books', payload);
    return response.data;
  },

  // Issue book
  issueBook: async (studentId: number, bookId: number): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/issue', null, {
      params: { 'student-id': studentId, 'book-id': bookId },
    });
    return response.data;
  },

  // Return book
  returnBook: async (studentId: number, bookId: number): Promise<string> => {
    const response = await apiClient.post<string>('/transactions/return', null, {
      params: { 'student-id': studentId, 'book-id': bookId },
    });
    return response.data;
  },
};
```

---

## 9. Known Backend Behaviors & Integration Notes

To ensure smooth frontend integration, keep the following backend behaviors in mind:

1. **Redis Caching Dependency**:
   - `StudentService` writes to Redis cache (`student::<id>`) on creation and reads from Redis on `findById(id)`.
   - Make sure Redis is running on `localhost:6379` in the backend environment; if Redis is down, student queries throw a connection exception resulting in HTTP 500.
2. **Spring Security `/error` Handling**:
   - In Spring Boot, when an unhandled server error occurs on a `permitAll()` endpoint (like `POST /students`), Spring forwards internally to `/error`.
   - Because `/error` is not explicitly permitted in security configuration, Spring Security returns `401 Unauthorized` instead of `500 Internal Server Error` to unauthenticated clients. If you receive a 401 on `POST /students`, it indicates an unhandled server exception (e.g. duplicate database entry or Redis downtime).
3. **Transaction History Endpoints**:
   - `GET /transactions/all` and `GET /transactions` are currently controller stubs returning `null` (HTTP 200 with empty body). The frontend should guard against null responses or render an empty state until the backend service repository layer for listing transactions is wired up.
4. **Issue Limit**:
   - Each student can issue a maximum of **3 books** simultaneously. Attempting to issue a 4th book triggers a 500 error (`"student has issued more books than max allowed"`).
5. **Overdue Fine**:
   - The default issuance threshold is **15 days**. Overdue returns accumulate a fine of **2 units/day**.
