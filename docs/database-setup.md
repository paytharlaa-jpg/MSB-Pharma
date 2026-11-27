# Database setup (Neon PostgreSQL)

The app stores its data in a Neon PostgreSQL database. The old SQLite files (`dev.db`) are no longer used.

## Connection links

Neon gives two links. Both go in the same two places.

| Variable | Which Neon link | Used for |
|---|---|---|
| `DATABASE_URL` | **Pooled** connection (host contains `-pooler`) | The running app |
| `DIRECT_URL` | **Direct** connection (Connection pooling switched off) | Creating / changing tables |

Where to put them:

1. **This computer:** the `.env` file in the project folder. `.env` is not uploaded to GitHub.
2. **Vercel:** Project → Settings → Environment Variables (Production, Preview and Development).

## Commands

```powershell
npx prisma db push
```
Creates or updates the tables in Neon to match `prisma/schema.prisma`.

```powershell
node scripts/db-transfer.js export backups/data.json
```
Backs up every table to a JSON file (the `backups` folder is not uploaded to GitHub).

```powershell
node scripts/db-transfer.js import backups/data.json
```
Loads a backup into an **empty** database.
