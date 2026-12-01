# RPS School Management System

A full-stack school management system built with **FastAPI, React, and MySQL** to streamline student admissions, academic administration, and school operations.

The system provides a RESTful API and a React-based frontend with authentication and role-based access control. It supports public student inquiries, admission workflows, academic class and subject management, teacher assignments, and student enrollment.

## Key Features

- **Student Management** — Student profiles, enrollment, class assignments, and supported status transitions.
- **Teacher Management** — Generated employee IDs, optional linked teacher accounts, editable staff profiles, class-teacher and class/subject assignments, assignment history, and a teacher portal for scoped students and examination marks.
- **Academic Management** — Class curricula, stream-specific subjects for grades 11–12, elective selection, examinations, marks, configurable grading scales, and published subject-level results.
- **Admission Management** — Public inquiries, interviews, admission applications, document submission, verification, and enrollment.
- **Authentication & Authorization** — JWT-based authentication and role-based permissions.
- **Dashboard** — Permission-scoped metrics, admission summaries, recent inquiries, and upcoming interview information.
- **API Documentation** — Interactive Swagger UI and OpenAPI specification.
- **Database Migrations** — Version-controlled schema management using Alembic.
- **Testing & Code Quality** — Pytest, Ruff, and frontend automated checks.

> **Implementation status:** Attendance and salary management pages are currently placeholders. Refer to the technical documentation for detailed module capabilities and limitations.

## Technology Stack

| Component | Technologies |
|---|---|
| Backend | Python 3.12+, FastAPI, SQLAlchemy 2.x, Pydantic v2 |
| Database | MySQL 8.0.16+ |
| Migrations | Alembic |
| Authentication | JWT, Argon2 |
| Frontend | React, TypeScript, Vite |
| Testing | Pytest, Vitest |
| Code Quality | Ruff, ESLint |
| Deployment | Docker, Docker Compose |

## Documentation

- [Technical Documentation](docs/technical-documentation.md) — Architecture, configuration, authentication, deployment, and operations.
- [API Reference](docs/api-reference.md) — API endpoints, schemas, request and response examples.
- [Database Schema Reference](docs/database-schema-reference.md) — Database tables, columns, relationships, and configured schema snapshot.

When the backend is running, interactive API documentation is available at:

- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

---

# Getting Started

## Prerequisites

Install the following before setting up the project:

- Python 3.12 or later
- MySQL 8.0.16 or later, or Docker Desktop with Docker Compose
- Node.js LTS and npm
- Git

The commands below assume **Windows PowerShell** and a repository-root working directory.

## 1. Create the MySQL Database

Using MySQL Workbench or a MySQL client connected as an administrator:

```sql
CREATE DATABASE school_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE USER 'school_user'@'localhost'
    IDENTIFIED BY 'replace-with-a-strong-password';

GRANT ALL PRIVILEGES ON school_db.*
    TO 'school_user'@'localhost';
```

If the database or user already exists, ensure the account has the required privileges.

## 2. Configure Environment Variables

Create the root `.env` file if it does not already exist:

```powershell
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}
```

Update the database connection string in `.env`:

```env
DATABASE_URL=mysql+pymysql://school_user:YOUR_PASSWORD@localhost:3306/school_db
```

Configure the initial administrator account:

```env
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=replace-with-a-strong-password
```

Keep `.env` out of source control. Add the generated application secrets after installing the
Python dependencies in the next step.

## 3. Create and Install the Python Environment

From the repository root:

```powershell
python -m venv .venv

.\.venv\Scripts\Activate.ps1

pip install -e ".[dev]"
```

If PowerShell blocks virtual environment activation:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process

.\.venv\Scripts\Activate.ps1
```

This policy change applies only to the current PowerShell session.

Generate the application secrets now that the required Python packages are installed:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"

python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Copy the output values into the root `.env` file:

```env
JWT_SECRET_KEY=your-generated-jwt-secret
ADMISSION_PII_ENCRYPTION_KEY=your-generated-fernet-key
```

Use the actual generated values. Do not leave the encryption key blank or commit `.env` to
source control. Keep the encryption key secure: changing it can make previously encrypted
admission data unreadable. Changing the JWT secret can invalidate existing tokens.

## 4. Apply Database Migrations and Seed Data

With the virtual environment activated:

```powershell
alembic upgrade head

python -m scripts.seed_db
```

The seed script creates the initial administrator when both initial-admin configuration values are provided.
It also creates the starter class catalog (Nursery, LKG, UKG, and grades 1–12), subject catalog,
class curricula, and the editable `DEFAULT` grading scale. Existing class offerings and grading
rules are preserved when the seed script is run again.

Database migrations must be applied before starting the API. The application does not automatically migrate the database during startup.

## 5. Start the Backend API

From the repository root:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Keep this terminal open.

Verify the API:

- Swagger UI: `http://127.0.0.1:8000/docs`
- Liveness check: `http://127.0.0.1:8000/live`
- Readiness check: `http://127.0.0.1:8000/ready`

The readiness endpoint checks database readiness.

## 6. Start the React Frontend

Open a **second PowerShell terminal** so the backend can continue running.

From the repository root:

```powershell
Set-Location frontend

if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}

npm install

npm run dev
```

Open the local URL printed by Vite. The default is:

`http://localhost:5173`

The frontend API base URL is configured through `VITE_API_BASE_URL` in `frontend/.env`. Its default is:

`http://127.0.0.1:8000/api/v1`

For VS Code port forwarding, forward frontend port `5173` and keep the API running locally on port `8000`. The frontend sends API requests through Vite, so you do not need to change CORS settings.

If the frontend connects directly to an API on a different origin, add the frontend's full URL to `CORS_ORIGINS` in the root `.env` file, then restart the API. In that setup, the earlier CORS guidance is correct.

---

# Testing and Code Quality

## Backend

Run from the repository root with the Python virtual environment activated:

```powershell
python -m pytest

python -m ruff check app
```

## Frontend

Run from the `frontend/` directory:

```powershell
npm run typecheck

npm run lint

npm run test:run

npm run build
```

The CI pipeline runs Ruff, applies Alembic migrations against MySQL 8.4, and executes the backend tests.

Most backend unit and API integration tests use isolated SQLite fixtures. Database-specific behavior should also be verified against the target MySQL environment.

---

# Docker Compose

Docker Compose can be used to run the database and API services.

Configure `MYSQL_ROOT_PASSWORD` in the root `.env` file before starting the services.

Run the following commands from the repository root:

```powershell
docker compose -f docker/docker-compose.yml up -d db

docker compose -f docker/docker-compose.yml --profile release run --rm migrate

docker compose -f docker/docker-compose.yml up -d api

docker compose -f docker/docker-compose.yml ps
```

The API is published on port `8000`, and the Docker MySQL database is published on host port `3307`.

Uploaded files are stored in a persistent named volume.

> **Warning:** `docker compose down -v` deletes the database and upload volumes. Use this command only when you intentionally want to remove the stored data.

Refer to the [Technical Documentation](docs/technical-documentation.md) for detailed deployment instructions.

---

# Common Setup Issues

| Issue | Resolution |
|---|---|
| MySQL `Access denied` (1045) | Verify database credentials, user privileges, and port. Local MySQL typically uses `3306`; Docker MySQL uses host port `3307`. |
| PowerShell script execution blocked | Run the process-scoped `Set-ExecutionPolicy` command from the Python setup section. |
| `pytest` not recognized | Activate `.venv` and use `python -m pytest`. |
| `node` or `npm` not recognized | Install Node.js LTS and reopen PowerShell. |
| npm cannot find `package.json` | Change directory to `frontend/` before running npm commands. |
| Missing database tables or columns | Run `alembic upgrade head` against the database configured in `.env`. |
| Invalid Fernet encryption key | Configure a valid `ADMISSION_PII_ENCRYPTION_KEY` generated using the command in the setup section. |
| Administrator cannot log in | Verify initial administrator settings and run `python -m scripts.seed_db`. |
| Frontend API requests fail due to CORS | Add the frontend's exact origin to `CORS_ORIGINS` in the root `.env` and restart the API. |
| npm audit reports vulnerabilities | Review the findings using `npm audit` or `npm audit --omit=dev`. Avoid `npm audit fix --force` without reviewing and testing breaking changes. |

For database migration recovery, refer to the [migration recovery notes](docs/technical-documentation.md#alembic-revision-and-schema-mismatch).

---

# Documentation Maintenance

The API reference and database schema reference are generated Markdown snapshots maintained alongside their source generator scripts.

After modifying API routes, schemas, database models, or migrations, regenerate the relevant documentation.

See the [Technical Documentation](docs/technical-documentation.md#20-documentation-maintenance) for the documentation maintenance workflow.

---

## License

Add the project's license information here when a license has been selected.
