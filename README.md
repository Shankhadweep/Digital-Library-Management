# 📚 Digital Library Management System

A full-stack Digital Library System featuring a **Spring Boot 3** REST API backend with **MySQL** and **Redis** caching, and a modern **React + Vite + Tailwind CSS** frontend.

---

## 📁 Project Structure

```text
.
├── .git/                 # Git version control
├── .gitignore            # Root git ignore
├── netlify.toml          # Netlify deployment configuration (Frontend)
├── render.yaml           # Render Blueprint configuration (Backend)
├── README.md             # Project documentation
│
├── backend/              # Spring Boot REST API
│   ├── Dockerfile        # Multi-stage production container build
│   ├── .dockerignore     # Container context exclusions
│   ├── pom.xml           # Maven project descriptor (Java 17, Spring Boot 3)
│   ├── mvnw / mvnw.cmd   # Maven wrappers
│   ├── src/              # Java source code & resources
│   │   ├── main/java/    # Spring Boot controllers, services, repositories
│   │   └── main/resources/ # application.properties
│   └── API_DOCUMENTATION.md # Detailed API endpoints documentation
│
└── frontend/             # React + Vite + TypeScript Frontend
    ├── package.json      # Dependencies and scripts
    ├── vite.config.ts    # Vite bundler & dev proxy configuration
    ├── tailwind.config.js# Tailwind CSS styling configuration
    ├── netlify.toml      # Frontend SPA rewrite rules
    ├── .env.example      # Environment variable template (VITE_API_BASE_URL)
    └── src/              # React components, contexts, and API client
```

---

## 🚀 Running Locally

### 1. Backend (Spring Boot)
Navigate to `backend`:
```bash
cd backend
./mvnw spring-boot:run
```
*Backend runs at `http://localhost:8081`.*

### 2. Frontend (React + Vite)
Navigate to `frontend`:
```bash
cd frontend
npm install
npm run dev
```
*Frontend runs at `http://localhost:5173` and automatically proxies API requests to `http://localhost:8081`.*

---

## ☁️ Deployment

- **Backend (Render):** Uses `backend/Dockerfile` with root directory set to `backend`.
- **Frontend (Netlify):** Builds from `frontend/` directory publishing `dist/`.
- **Database & Cache:** Supports **TiDB Serverless** (MySQL) and **Upstash** (Redis) via environment variables.
