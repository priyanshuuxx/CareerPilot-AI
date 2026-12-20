# Database design

```mermaid
erDiagram
  User ||--|| Profile : owns
  User ||--o{ Session : authenticates
  User ||--o{ Resume : stores
  User ||--o{ Job : imports
  Job ||--o| Application : tracks
  Application ||--o{ ApplicationEvent : records
  User ||--o{ DiscoverySchedule : configures
  DiscoverySchedule ||--o{ DiscoveryRun : records
  User ||--o| GmailConnection : authorizes
  User ||--o| GmailState : initiates
```

Prisma defines constraints and relations in `apps/api/prisma/schema.prisma`. Five checked-in migrations set up the tables, scheduling, Gmail, job bookmarks, and password recovery. Each job belongs to exactly one account. Applications inherit ownership through the job foreign key. Per-account job fingerprints and unique application job IDs enforce deduplication. The API uses account identifiers from expiring server-side sessions.

Flexible candidate fields are validated with Zod before storage in a profile JSON column. Resumes are private byte arrays with separate extracted text. OAuth refresh tokens are stored with authenticated encryption. Workspace export excludes passwords, recovery codes, sessions, and tokens. Account deletion cascades through owned records. PostgreSQL backups require separate retention and access controls.
