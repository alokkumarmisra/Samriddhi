# OpenRoute TMS — 100% Free & Open-Source Stack & Deployment Guide

## 1. Zero-Cost Open-Source Components Used

| Capability | Open-Source Library / Service | License | Cost |
| :--- | :--- | :--- | :--- |
| **Interactive Maps** | Leaflet + OpenStreetMap Tiles | BSD-2-Clause / ODbL | ₹0 |
| **Routing & Distance** | OSRM (Open Source Routing Machine) + Nominatim + Built-in Indian Hub Fallback | BSD-2-Clause | ₹0 |
| **Primary Database** | Node.js Embedded SQLite (`node:sqlite`, WAL ACID) or Self-Hosted PostgreSQL / Supabase | Public Domain / PostgreSQL | ₹0 |
| **Web Admin Dashboard** | React 19 + TypeScript + Tailwind CSS v4 + Recharts | MIT | ₹0 |
| **PDF Quotations & Invoices** | jsPDF + jsPDF-AutoTable | MIT | ₹0 |
| **Excel Report Exports** | Open SpreadsheetML `.xls` Exporter | MIT | ₹0 |
| **Email OTP Delivery** | Nodemailer + Free SMTP (Brevo 300/day, Zoho Mail, or Self-Hosted Mailpit) | MIT-0 | ₹0 |
| **Mobile & Driver Mode** | Flutter + `flutter_map` (OSM) + `sqflite` Offline Queue (`/mobile_app`) | BSD-3-Clause | ₹0 |

## 2. Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000` and persists all records automatically in `./data/tms.sqlite`.

## 3. Enabling Live SMTP Email OTP (Free Tier)

Set these variables in `.env` (never commit secrets):

```env
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_smtp_login
SMTP_PASS=your_smtp_key
SMTP_FROM="Your Travel Agency <noreply@yourdomain.in>"
```

When `SMTP_HOST` is omitted, OTP codes are routed strictly to the local in-app Preview Inbox for zero-cost testing.

## 4. Backup & Restore

- **One-Click UI Backup**: Sign in as Owner -> `Settings` -> `Export JSON Backup`.
- **SQLite File Backup**: Copy `./data/tms.sqlite` via daily cron (`sqlite3 data/tms.sqlite ".backup 'backups/tms-$(date +%F).sqlite'"`).
- **PostgreSQL / Supabase Migration**: Apply `supabase/migrations/001_init_tms.sql` to any free PostgreSQL or self-hosted Supabase instance.
