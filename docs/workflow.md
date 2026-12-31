# Phase-Gated Execution Workflow

Every implementation phase MUST be executed sequentially with explicit user verification:

1. **Phase 1**: Monorepo Setup & Clean Architecture Skeleton.
2. **Phase 2**: Direct PostgreSQL 19 Schema & Migration Runner.
3. **Phase 3**: Single-Email Google OAuth 2.0 & Encrypted User Sessions.
4. **Phase 4**: Direct Drive Upload URLs, Folder Auto-Creation & Core APIs.
5. **Phase 5**: React Frontend (Tables, Details Page, Multi-HR & Resume Selection).
6. **Phase 6**: Production Static Serving, Memory & Latency Verification.

## Gate Rules

- Implement only one phase at a time.
- Run that phase's checks and provide exact manual test instructions.
- For any UI change, apply matching changes in `android/`, rebuild `app-debug.apk`, copy it to `apps/web/public/downloads/jobboard.apk`, and rebuild `apps/web` so the web download stays current.
- Wait for explicit user approval before starting the next phase.
