# 🚛 SwiftHaul — Truck Dispatch Management System

A full-stack truck dispatch platform built for Pakistani logistics operations. Manages loads, drivers, quotes, payments, and real-time delivery tracking.

![SwiftHaul](https://img.shields.io/badge/SwiftHaul-Dispatch%20System-FF4500?style=for-the-badge&logo=truck)
![Node.js](https://img.shields.io/badge/Node.js-v18+-339933?style=flat&logo=node.js)
![SQL Server](https://img.shields.io/badge/SQL%20Server-MSSQL-CC2927?style=flat&logo=microsoftsqlserver)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat)

---

## ✨ Features

### Public
- 📋 **Quote Request Form** — distance-based pricing using Google Maps Distance Matrix API with Pakistani city fallback
- 📍 **Live Price Preview** — instant estimate before submitting (route + distance + cargo multiplier)
- 📧 **Email Confirmations** — rich HTML emails sent to customers on quote received, approved, in-transit, and delivered

### Admin Portal
- 📊 **Dashboard** — live stats: active loads, pending quotes, revenue, driver count
- 🚚 **Manage Loads** — create, assign, track, and update all loads
- 👤 **Driver Management** — view all drivers, status, ratings, truck details
- 💬 **Quote Approvals** — approve quotes → auto-creates load, reject with reason
- 💰 **Payments** — view payment breakdown per driver, mark as paid
- 🔔 **Real-time Socket Updates** — load status changes push instantly to all connected clients

### Driver Portal
- 📦 **My Loads** — see all assigned loads (as rider OR as truck owner)
- 🛣️ **Live Truck Tracker** — animated truck moves along route with step-based progress
- 🚛 **Start Transit / Mark Delivered** — driver controls their own trip status
- 💳 **My Payments** — view earnings, pending/paid breakdown, split percentage
- 👤 **Profile** — manage personal and vehicle info

### Truck Owner / Rider Split System
- When a driver rides **their own truck** → receives **100%** of load revenue
- When a different driver rides the truck owner's vehicle → **60% to owner, 40% to rider**
- Truck owner receives email when their vehicle is assigned to another driver
- Both roles visible on the driver portal with clear badges

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Vanilla JS, HTML5, CSS3 (Single Page App) |
| **Backend** | Node.js, Express.js |
| **Database** | Microsoft SQL Server (MSSQL) |
| **Auth** | JWT (access + refresh tokens), bcryptjs |
| **Real-time** | Socket.IO |
| **Email** | Nodemailer (Gmail SMTP) |
| **Pricing** | Google Maps Distance Matrix API |
| **Security** | Helmet, CORS, express-rate-limit, express-validator |

---

## 📁 Project Structure

```
swifthaul-dispatch/
├── client/                     # Frontend (Vanilla JS SPA)
│   ├── index.html
│   ├── css/
│   │   └── main.css
│   └── js/
│       ├── api.js              # All backend API calls
│       ├── app.js              # Router + shared components
│       ├── auth.js             # Auth state management
│       ├── socket.js           # Socket.IO client
│       └── pages/
│           ├── home.js
│           ├── quote.js        # Quote form with live pricing
│           ├── admin-dashboard.js
│           └── driver-dashboard.js
│
└── server/                     # Backend (Node.js + Express)
    ├── server.js               # Entry point
    ├── .env                    # Environment variables (not committed)
    ├── config/
    │   ├── db.js               # MSSQL connection + query helper
    │   ├── initDb.js           # Database schema initialisation
    │   └── migrate.js          # Migration: payments table + new columns
    ├── controllers/
    │   ├── authController.js
    │   ├── loadController.js   # Loads, assign driver, status updates
    │   ├── driverController.js # Driver profile, my-loads, stats
    │   ├── quoteController.js  # Quotes, pricing, Google Maps
    │   ├── paymentController.js# Payment records, split logic
    │   ├── vehicleController.js
    │   └── contactController.js
    ├── routes/
    ├── middleware/
    ├── socket/
    │   └── socketManager.js
    └── utils/
        └── email.js
```

---

## 🚀 Setup & Installation

### Prerequisites
- Node.js v18+
- Microsoft SQL Server (local or Azure)
- Gmail account with App Password (for emails)
- Google Maps API key (optional, for accurate distance pricing)

### 1. Clone the repository

```bash
git clone https://github.com/Jannat-ul-Mava/swifthaul-dispatch.git
cd swifthaul-dispatch
```

### 2. Install server dependencies

```bash
cd server
npm install
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and fill in your values:

```env
DB_SERVER=localhost
DB_PORT=1433
DB_NAME=swifthaul
DB_USER=sa
DB_PASSWORD=your_password

JWT_SECRET=your_64_char_secret
JWT_REFRESH_SECRET=your_other_64_char_secret

EMAIL_USER=your_gmail@gmail.com
EMAIL_PASS=your_16char_app_password

GOOGLE_MAPS_API_KEY=your_key_here   # optional
```

### 4. Initialise the database

```bash
# Creates all tables and seeds default admin user
node config/initDb.js

# Run migrations (adds payments table, distance_km columns)
node config/migrate.js
```

### 5. Start the server

```bash
node server.js
# or with auto-reload:
npm run dev
```

Server runs on `http://localhost:5000`

### 6. Open the frontend

Open `client/index.html` with **VS Code Live Server** (default: `http://127.0.0.1:5500`)

> Make sure `CLIENT_URL=http://127.0.0.1:5500` in your `.env` matches your Live Server port.

---

## 🔑 Default Credentials

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@swifthaul.pk` | `Admin@123` |

> ⚠️ Change the admin password before deploying to production.

---

## 📧 Email Setup (Gmail)

1. Enable **2-Step Verification** on your Google Account
2. Go to **Google Account → Security → App passwords**
3. Create an App Password for "Mail"
4. Copy the 16-character password into `EMAIL_PASS` in `.env`

Emails are sent for:
- ✅ Quote received (to customer)
- ✅ Quote approved (to customer)
- ✅ Load assigned (to rider)
- ✅ Truck assigned (to truck owner, when different from rider)
- ✅ Transit started (to driver + customer)
- ✅ Delivered (to driver + customer)

---

## 🗺️ Google Maps Pricing (Optional)

Without a key the system uses a built-in Pakistani city coordinate table for fallback distance estimates and marks quotes as "estimated".

To enable accurate pricing:
1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Enable the **Distance Matrix API**
3. Create an API key under Credentials
4. Add it to `.env` as `GOOGLE_MAPS_API_KEY`

**Pricing formula:**
```
price = weight_tonnes × distance_km × Rs12 × cargo_multiplier
```

| Cargo | Multiplier |
|---|---|
| Electronics | 1.8× |
| Machinery | 1.6× |
| Chemicals | 1.5× |
| Furniture | 1.3× |
| Food Items | 1.2× |
| Textiles | 1.1× |
| Other | 1.0× |

Minimum quote: **Rs 2,000**

---

## 💰 Payment Split Logic

| Scenario | Truck Owner | Rider |
|---|---|---|
| Same driver owns and rides | 100% | — |
| Different owner and rider | 60% | 40% |

Payments are created automatically when a load is marked **Delivered**. Admin marks them as paid from the Payments tab.

---

## 🔌 API Endpoints

### Auth
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/register` | Register driver |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Get current user |

### Loads
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/loads` | Get all loads (admin) |
| POST | `/api/loads` | Create load |
| PATCH | `/api/loads/:id/assign` | Assign driver + truck owner |
| PATCH | `/api/loads/:id/status` | Update status/progress |
| DELETE | `/api/loads/:id` | Delete load |

### Quotes
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/quotes/price-preview` | Live price estimate (public) |
| POST | `/api/quotes` | Submit quote request |
| GET | `/api/quotes` | Get all quotes (admin) |
| PATCH | `/api/quotes/:id/approve` | Approve → creates load |
| PATCH | `/api/quotes/:id/reject` | Reject with reason |

### Drivers
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/drivers` | Get all drivers (admin) |
| GET | `/api/drivers/my-loads` | Driver's own loads |
| GET | `/api/drivers/my-stats` | Driver stats |

### Payments
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/payments` | Get payments |
| GET | `/api/payments/summary` | Payment summary totals |
| PATCH | `/api/payments/:id/paid` | Mark as paid (admin) |

---

## 🛡️ Security

- Passwords hashed with **bcryptjs**
- Routes protected with **JWT middleware**
- Rate limiting on login: 10 attempts per 15 min (production), 100 (development)
- Input validation with **express-validator**
- HTTP security headers via **Helmet**
- CORS restricted to `CLIENT_URL`

---

## 📝 License

MIT © [Jannat-ul-Mava](https://github.com/Jannat-ul-Mava)