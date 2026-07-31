# Preeti Sasmal — Art Gallery & Store

A production-ready online gallery and store: multi-page site, SQLite-backed
artwork catalog, a password-protected admin panel, commission requests, and
Razorpay checkout — built on top of your original design (same fonts, colors,
layout, and animations, untouched).

This version has been hardened for real-world launch: rate limiting, input
validation, a proper relational database, atomic "no double-selling"
checkout, and zero known dependency vulnerabilities.

---

## 1. What's inside

```
├── server/
│   ├── server.js             App entry point (security middleware, sitemap, routes)
│   ├── db/
│   │   ├── schema.sql         The database schema (artworks, orders, commissions, messages)
│   │   ├── index.js           SQLite connection + id/slug helpers
│   │   ├── migrate.js         One-time import of your original 9 artworks
│   │   └── seed-legacy-db.json Your original catalog, used only for that import
│   ├── data/                  gallery.db lives here once the server has run (gitignored)
│   ├── routes/                API endpoints (artworks, commissions, contact, orders, admin)
│   ├── middleware/
│   │   ├── auth.js            Protects /admin routes with a JWT check
│   │   └── rateLimit.js        Login / form / checkout rate limits
│   └── utils/                 Mailer, validation/escaping, DB row → JSON serializers
├── public/                    Everything served to visitors (unchanged design)
├── scripts/
│   ├── hash-password.js       Generates your admin password hash
│   └── backup-db.js           Copies the live database to server/data/backups/
├── .env.example                Copy to .env and fill in your real values
└── package.json
```

**What changed from the previous version:** the database is now real SQLite
(`server/db/schema.sql` + `better-sqlite3`) instead of a single JSON file —
same idea (still swappable for hosted Postgres later, see §10), but now with
types, constraints, indexes, and no risk of two buyers both "winning" the
same artwork. Nothing about the visual design or the public API endpoints
changed, so nothing on the frontend needed to change either.

---

# 📸 Project Preview

## 🏠 Landing Page

The homepage introduces visitors to the gallery with a premium, handcrafted aesthetic, highlighting featured artworks and encouraging collectors to explore.

<p align="center">
  <img src="./public/images/image1.png" width="100%" alt="Landing Page">
</p>

---

## 🖼️ Gallery

Browse original acrylic paintings and pencil sketches with category filters, artwork status, and detailed artwork pages.

<p align="center">
  <img src="./public/images/image2.png" width="100%" alt="Gallery">
</p>

<p align="center">
  <img src="./public/images/image3.png" width="100%" alt="Gallery Grid">
</p>

---

## 🎨 Commission Page

Visitors can request custom artwork by providing their preferred artwork type, size, budget, deadline, and reference details.

<p align="center">
  <img src="./public/images/image4.png" width="100%" alt="Commission">
</p>

---

## 👩‍🎨 About the Artist

A dedicated artist profile showcasing experience, artistic philosophy, achievements, and personal introduction.

<p align="center">
  <img src="./public/images/image5.png" width="100%" alt="About">
</p>

---

## 📬 Contact

A clean contact page allowing collectors to reach out directly via form, email, Instagram, or WhatsApp.

<p align="center">
  <img src="./public/images/image6.png" width="100%" alt="Contact">
</p>

---

## 🔒 Admin Dashboard

A secure admin panel for managing the entire gallery.

Features include:

- Add new artworks
- Edit artwork information
- Upload images
- Mark artworks as Available / Sold / Reserved
- Feature artworks on the homepage
- Manage commission requests
- View customer orders
- Read contact messages

<p align="center">
  <img src="./public/images/image7.png" width="100%" alt="Admin Dashboard">
</p>

---

## 2. Running it locally

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
cp .env.example .env
npm start
```

Visit **http://localhost:3000**. On first run, the server automatically
seeds the database with your 9 existing artworks (pulled from the original
catalog) — you'll see a line like `Seeded database with 9 artwork(s)...` in
the console. This only happens once; after that the database is the source
of truth.

## 3. Logging into the admin panel

Go to **http://localhost:3000/admin** (once deployed, `yourdomain.com/admin`).

The default password is **`changeme123`** — change it before doing anything
else:

```bash
npm run hash-password -- "yourNewPassword"
```

Copy the printed line into `.env` as `ADMIN_PASSWORD_HASH`, then restart the
server. **The server will refuse to start in production (`NODE_ENV=production`)
if you're still using the default password** — this is intentional, so you
can't accidentally launch with it.

There's a single admin account by design — this is your personal gallery,
not a multi-user platform. Login attempts are rate-limited (10 per 15
minutes) to make password guessing impractical.

From the dashboard you can:
- **Artworks tab** — add new pieces (with image upload), edit price/medium/
  description, change status (Available / Reserved / Sold / Commission
  Available), toggle "Featured" (controls the homepage), or delete a piece.
  Changes go live immediately — no HTML editing, ever.
- **Commissions tab** — every commission request lands here, with the
  buyer's contact details, budget, deadline, notes, and their reference
  image (click "View").
- **Orders tab** — every order (online or Cash on Delivery), with the
  buyer's name, email, phone, and shipping address; the payment method
  used; a payment-status dropdown (Pending / Paid / Failed / Cancelled);
  and a shipping-status dropdown (Not shipped / Packed / Shipped /
  Delivered). **This is where you confirm Cash on Delivery payments** — see
  §4 below.
- **Messages tab** — every "Quick Enquiry" / contact form submission.

This dashboard **is** the "orders/commissions page only available to you" —
it's already exactly that: password-protected, not linked from anywhere on
the public site, and not indexed by search engines.

---

## 4. Payment methods: Online (Razorpay) and Cash on Delivery

The "Buy Now" button on every artwork page opens a form asking for the
buyer's name, email, phone, and shipping address, then lets them choose:

- **Pay Online** — goes through Razorpay checkout (card/UPI/netbanking).
  On success, the order is automatically marked "Paid" and the artwork
  "Sold" — no admin action needed. Requires Razorpay keys (see §5 below);
  until then, this option shows a message pointing the buyer to WhatsApp
  instead.
- **Cash on Delivery** — no payment gateway involved. The order is created
  immediately with payment status "Pending," you and the buyer both get a
  confirmation email, and the artwork is reserved so nobody else can buy it
  while you arrange delivery. **You confirm payment yourself**: once
  you've collected the cash on delivery, go to the Orders tab and change
  that order's payment dropdown to "Paid" — this automatically marks the
  artwork "Sold." If a COD order falls through, set it to "Cancelled"
  instead, which puts the artwork back to "Available" automatically.

Either way, an artwork can never be sold to two people at once: the moment
someone starts checkout (online or COD), it's atomically reserved. Online
reservations that never complete payment auto-release after 30 minutes;
COD reservations stay reserved until you mark them Paid or Cancelled in
the Orders tab (since you're the one collecting the cash, there's no
automatic timeout for those).

---

## 5. Connecting Razorpay (for the "Pay Online" option)

Right now, "Buy Now" on an artwork page tells the visitor to use WhatsApp or
Instagram instead — the rest of the site works fully without this step.

To accept real online payments:

1. Create an account at [razorpay.com](https://razorpay.com) and complete
   business KYC (this is Razorpay verifying you as a real merchant — it
   requires your PAN/bank details and can take a day or two; I can't do this
   step for you).
2. In the Razorpay dashboard, go to **Settings → API Keys** and generate a
   key pair.
3. Add them to `.env`:
   ```
   RAZORPAY_KEY_ID=rzp_live_xxxxxxxx
   RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxx
   ```
4. Restart the server. "Buy Now" will now open the real Razorpay checkout,
   verify payment server-side, mark the artwork "Sold" automatically, and
   email both you and the buyer a confirmation.

**How double-selling is prevented:** the moment a buyer starts checkout, the
artwork is atomically marked `reserved` (nobody else can start checkout on
it while that's true). If they don't complete payment within 30 minutes, it
automatically reverts to `available`. If payment succeeds, it becomes `sold`.

Use Razorpay's **test keys** first (same dashboard) to run a full purchase
with a test card before switching to live keys.

---

## 6. Connecting email (order & commission confirmations)

Until this is set up, emails print to the server log instead of sending —
nothing breaks, you just won't get real emails yet.

**With Gmail (simplest):**
1. Turn on 2-Step Verification on the Google account you want to send from.
2. Create an App Password at
   [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Add to `.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your@gmail.com
   SMTP_PASS=the-16-character-app-password
   SMTP_FROM=your@gmail.com
   ADMIN_EMAIL=sasmalpreeti@gmail.com
   ```
Any other SMTP provider (Zoho Mail, SendGrid, etc.) works the same way —
just change the host/port.

All user-supplied text (name, message, notes, etc.) is HTML-escaped before
being placed into these emails, so a malicious submitter can't inject links
or markup into what you read.

---

## 7. Deploying it live

This is a single Node app (backend + static site together), so any Node
host works. Two easy options:

**Render.com** (free tier available)
1. Push this folder to a GitHub repo (node_modules is gitignored — Render
   runs `npm install` itself).
2. New → Web Service → connect the repo.
3. Build command: `npm install`. Start command: `npm start`.
4. Add all your `.env` values under "Environment", **plus `NODE_ENV=production`**.
5. **Add a persistent disk** (Render → your service → Disks) and set
   `DB_PATH` to a path on that disk, e.g. `/data/gallery.db`. Without this,
   your database resets to the seeded 9 artworks on every redeploy — see §9.

**Railway.app** — same idea: connect the repo, add environment variables
(including a persistent volume mounted for `DB_PATH`), it builds and deploys
automatically on push.

Either way, once deployed:
- Point your domain (or subdomain) at it.
- Set `SITE_URL` in `.env` to your real domain — the sitemap at `/sitemap.xml`
  is generated from this plus your live artwork catalog, so it's always
  current (no more editing a static XML file by hand).
- Update `RAZORPAY_KEY_ID` to your live key when ready.

---

## 8. Instagram bio link

Point your Instagram bio link to your deployed homepage
(e.g. `https://preetisasmalart.com`). Every artwork's "View on Instagram"
button already points back to `@sasmal_preeti`.

---

## 9. Backing up your data

`server/data/gallery.db` is a real file on disk. Run this occasionally
(especially before any deploy or big admin-panel change):

```bash
npm run backup
```

This copies the live database into `server/data/backups/` with a timestamp.
Download that folder periodically so you always have an off-server copy —
especially important if your host doesn't give you a persistent disk.

---

## 10. Growing it further

The database layer is intentionally isolated in `server/db/index.js` and
`server/db/schema.sql` — every route only ever calls `db.prepare(...)`
against that one connection, so each of these is a contained change, not a
rewrite:
- **Hosted Postgres** — swap `better-sqlite3` for `pg`/Prisma once you
  outgrow a single SQLite file (e.g. you want automatic off-server backups,
  multi-region reads, or you're on a host with no persistent disk at all).
- **Multiple admin users / roles** — extend `routes/admin.js` and
  `middleware/auth.js`.
- **Coupons, international payments, blog, analytics** — each is a new
  route + a new admin tab, following the same pattern as
  `orders.js`/`commissions.js`.
- **Image optimization** — uploads are stored as-received; adding `sharp` to
  auto-resize/convert to WebP on upload would cut page-load times further.

---

## 11. Support

If something doesn't start: run `npm install` again, confirm `.env` exists
(copied from `.env.example`), and check the terminal output — error messages
point at the missing/incorrect value directly. If the server exits
immediately with a `FATAL:` message, that's a deliberate safety check (see
§3) — the message tells you exactly what to fix.
