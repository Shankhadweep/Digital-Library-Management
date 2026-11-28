# 📚 Digital Library Frontend

A modern, responsive React + TypeScript + Vite frontend application for the **Digital Library Management System**, built to interact with all backend REST APIs.

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd frontend
npm install
```

### 2. Configure Backend API URL (.env)
The frontend uses the `.env` file to configure where requests are directed:
```env
# Default local Spring Boot backend:
VITE_API_BASE_URL=http://localhost:8081
```
> 💡 **Tip**: Whenever you change your backend server host, port, or deploy to a remote URL, simply update `VITE_API_BASE_URL` in `.env` and restart the Vite dev server!

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 4. Build for Production
```bash
npm run build
```

---

## 🔑 Authentication & Demo Access

The backend requires **HTTP Basic Authentication**.
- **Quick Demo Admin**: Click the **"Demo Admin"** button in the header or login modal to instantly authenticate as `admin:admin123`.
- **Student Mode**: Use the **"Register Student"** modal to create a new student account (`POST /students`), then log in to view personal profile details and borrow books.

---

## 🛠️ Endpoints Implemented

| Endpoint | Method | Feature in Frontend |
| :--- | :--- | :--- |
| `/books/all` | `GET` | Books catalog grid, statistics counter |
| `/books/find-by-name?name=` | `GET` | Live title search bar |
| `/books/find-by-genre?genre=` | `GET` | Genre filter tabs (All, Science, Fictional, Non-Fictional) |
| `/books` | `POST` | "Add Book" modal with author auto-association (Admin) |
| `/students` | `POST` | "Register Student" modal (Public) |
| `/students/{id}` | `GET` | Student ID lookup modal |
| `/students/details` | `GET` | "My Profile" tab from authenticated context |
| `/admin` | `POST` | "Create Admin" modal (Admin) |
| `/transactions/issue` | `POST` | 1-Click "Issue" button on available book cards |
| `/transactions/return` | `POST` | 1-Click "Return" button on issued book cards |
| `/transactions/all` | `GET` | Transaction audit modal with filters (Admin) |
| `/transactions` | `GET` | Transaction date-range history query (Student) |

---

## 📂 Project Structure

```
frontend/
├── .env                # Configurable backend API base URL
├── .env.example        # Environment variable template
├── package.json        # Dependencies & scripts
├── vite.config.ts      # Vite dev server & proxy configuration
├── tailwind.config.js  # Styling system configuration
├── src/
│   ├── api/            # Axios client & service modules for all 12 endpoints
│   │   ├── client.ts
│   │   ├── bookService.ts
│   │   ├── studentService.ts
│   │   ├── adminService.ts
│   │   └── transactionService.ts
│   ├── components/     # React UI components & modals
│   │   ├── Navbar.tsx
│   │   ├── BookCard.tsx
│   │   ├── BookList.tsx
│   │   ├── AddBookModal.tsx
│   │   ├── CreateAdminModal.tsx
│   │   ├── StudentRegisterModal.tsx
│   │   ├── StudentProfileModal.tsx
│   │   ├── IssueBookModal.tsx
│   │   ├── TransactionModal.tsx
│   │   └── LoginModal.tsx
│   ├── context/        # Authentication & Toast notification providers
│   │   ├── AuthContext.tsx
│   │   └── ToastContext.tsx
│   ├── types/          # TypeScript interfaces for entities & payloads
│   │   └── index.ts
│   ├── App.tsx         # Main application shell
│   └── main.tsx        # React DOM entry
```
