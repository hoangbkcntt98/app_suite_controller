# Independent apps

The four Next.js apps can run as Docker Compose services with a shared PostgreSQL
service. Compose publishes the apps only on localhost so the existing host Nginx
can continue to proxy requests to them.

| Folder | Domain root app | Notes |
| --- | --- | --- |
| `manga-web/` | Manga Web | PostgreSQL and Manga migrations |
| `lifequest/` | LifeQuest | PostgreSQL, uploads, and VAPID settings |
| `japanese-lab/` | Japanese Lab | Reads Manga Web's PostgreSQL data |
| `batch-job-management/` | BatchJobManagement | Separate UI/API; Python jobs stay in parent `jobs/` |

Copy each `.env.example` to the env file used by Compose (`.env` for
Batch Job Management, Japanese Lab, and LifeQuest; `.env.local` for Manga Web).
Keep production secrets outside git. Manga Web and Japanese Lab share `DATABASE_URL`
and the Manga authentication tables; on different subdomains, configure
`MANGA_AUTH_COOKIE_DOMAIN` to a shared parent domain if browser sessions must
cross between them.

## Docker Compose

1. Copy `.env.compose.example` to `.env.compose` and set a strong,
   URL-safe `POSTGRES_PASSWORD`.
2. Copy each app's `.env.example` to the appropriate env file above and fill in
   required secrets/settings. Compose overrides `DATABASE_URL` to use the
   `postgres` service and the `app_suite` schema.
3. Start the stack with `sudo docker compose --env-file .env.compose up -d --build`.
   The apps are available to host Nginx at `127.0.0.1:3009` (Manga Web),
   `:3011` (Japanese Lab), `:3010` (LifeQuest), and `:3008` (Batch Job
   Management). PostgreSQL is exposed only on `127.0.0.1:5432` for the
   existing host-side Python scheduler.

PostgreSQL data is persisted in the `postgres_data` volume; LifeQuest uploads
and Manga images use the existing app folders as bind mounts. On a fresh host,
the first start creates an empty database. It does not
import the existing production database or migrate its data. Before switching
traffic, back up and restore existing data into this service (or deliberately
configure the apps to use the existing database), then apply each app's
migrations. Do not run `sudo docker compose down -v` unless you intend to delete
these persistent volumes.

Batch Job Management's UI/API runs in Compose, but its Python scheduler remains
a separate worker and needs its own Python runtime, workspace, and database
configuration as described below.

Batch Job Management needs `BATCH_JOB_WORKSPACE_ROOT` set to the absolute path of
the checkout containing `jobs/`. The existing scheduler remains a separate
worker process from the parent checkout and must use the same database settings,
workspace root, and job table names as the UI. Generated files, uploads, and
credentials remain outside app folders.

Migration SQL lives in each app's `db-migrations/` directory. Apply those SQL
files to the existing database before directing traffic to the new deployments;
do not create a new database if the current apps already contain production
data.
