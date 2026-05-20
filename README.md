# The Pulse - Iligan City Survivability Platform

The Pulse is a full-stack emergency survivability platform for Iligan City built with React, Node.js, and Neo4j. It provides a live infrastructure map, role-based operations, and disaster response tools for public responders, utility engineers, and CDRRMO administrators.

## Core Capabilities

- Unauthenticated read-only First Responder portal with 1-hop shortest path routing overlays on Leaflet.
- Worker authentication via QR token or credential login.
- Form-based Utility Engineer registration with immediate `isApproved: false` authorization guard until an Admin approves the account.
- Streamlined Admin Tools panel with:
  - Immersive modal-driven Management Dashboard
  - User Approval grids for Utility Engineer activation
  - Database-native Cypher Script (`.cql`) backup download engine
- Infrastructure graph CRUD, failure simulation, and throughput tuning.
- Globally floating theme button matrix for adaptive CSS light and dark color mapping.

## Architecture

### Frontend

- React + Vite
- Tailwind CSS
- React Leaflet for map rendering
- html5-qrcode + qrcode.react for QR workflows
- Recharts for analytics dashboard visualizations

### Backend

- Node.js + Express
- Neo4j driver
- Role-aware auth and registration APIs
- Admin approval APIs
- Cypher backup generation APIs

### Database

- Neo4j graph database
- Infrastructure nodes and weighted relationships (`CONNECTED_TO`, `FEEDS`, `DEPENDS_on`)
- Worker identity graph with role and approval state metadata

## Project Setup

Follow one of the approaches below depending on whether you run locally with Node or use Docker.

### A. Local (Node) — development

1. Install dependencies:

```bash
cd backend
npm install

cd ../frontend
npm install
```

2. Configure backend environment:

Create `backend/.env` (example):

```env
NEO4J_URI=neo4j://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password_here
NEO4J_DATABASE=neo4j
PORT=5000
```

3. Seed baseline graph and default workers:

```bash
cd backend
npm run seed:pulse
```

4. Run backend and frontend in dev mode:

```bash
cd backend
npm run dev

cd ../frontend
npm run dev
```

Frontend: `http://localhost:5173`
Backend API: `http://localhost:5000`

### B. Docker (recommended for quick environment parity)

Prerequisite: Docker and Docker Compose installed.

From the repository root run:

```bash
docker-compose up --build
```

This will start services for the backend, frontend, and the Neo4j container as configured in `docker-compose.yml`.

To stop and remove containers:

```bash
docker-compose down
```

## Default System Credentials

| Role | Username / Email | Password | Valid QR Token Data |
| :--- | :--- | :--- | :--- |
| **CDRRMO Admin** | admin@pulse.gov.ph | admin2026 | QR_ADMIN_2026 |
| **Utility Engineer** | engineer@pulse.gov.ph | engineer2026 | QR_ENG_2026 |

## Access Model

### Public / First Responder (Unauthenticated)

- Read-only map access
- Node inspection and network visibility
- 1-hop shortest route computation overlay between selected start/end points

### Utility Engineer

- Sign in with approved account only
- Throughput adjustment controls
- Infrastructure dependency visibility
- Analytics dashboard access
- No destructive admin operations

### CDRRMO Admin

- Full infrastructure management controls
- Modal-driven Management Dashboard and asset grid workflows
- Pending engineer approval management
- Failure simulation controls
- Native `.cql` backup export

## Feature Notes

### Registration and Approval Guard

- Engineer registration stores account with `role: "Utility Engineer"` and `isApproved: false`.
- Pending users are blocked from full auth until Admin approval toggles `isApproved: true`.

### Backup Engine

- Backup export is generated as downloadable Cypher script.
- Output can be replayed directly into Neo4j as a data recovery baseline.

### Session and UX Layer

- Session persistence with browser storage and expiry validation.
- Global floating theme controls with adaptive light/dark palette behavior.

## Important NPM Scripts

### Backend

```bash
npm run dev          # Start backend in watch mode
npm run start        # Start backend in production mode
npm run seed:pulse   # Unified Neo4j reset + seed (recommended)
npm run seed         # Legacy grid seed script
```

### Frontend

```bash
npm run dev          # Start Vite dev server
npm run build        # Production build
npm run preview      # Preview production build
```

## API Surface (High-Level)

- `POST /api/auth/qr-login`
- `POST /api/auth/password-login`
- `POST /api/auth/register-engineer`
- `GET /api/admin/pending-engineers`
- `POST /api/admin/approve-engineer/:id`
- `GET /api/infrastructure/graph`
- `POST /api/infrastructure`
- `PUT /api/infrastructure/:id`
- `DELETE /api/infrastructure/:id`
- `POST /api/infrastructure/pathfind`
- `POST /api/infrastructure/stress-test`
- `GET /api/backup`

## Recommended Verification Checklist

1. Run `npm run seed:pulse` and confirm graph reset + reseed completes.
2. Sign in with Admin credentials and verify full Admin Tools visibility.
3. Sign in with Utility Engineer credentials and verify role-limited tools.
4. Test Public portal route overlay without authentication.
5. Download backup and confirm `.cql` payload is generated.

## Contributing

Contributions, bug reports, and feature requests are welcome. Open an issue or a pull request describing the change.

## License

This project is provided as-is for educational and civic purposes. No formal license specified.
