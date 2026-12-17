# Motor Times — Automotive Digital Magazine & News Platform

A modern, high-performance, fully responsive automotive digital magazine, news portal, and Content Management System (CMS) built with Node.js, Express, EJS, and PostgreSQL.

---

## Features

### Public Digital Magazine
- **Hero Grid System**: Dynamic large featured story with secondary cards, perfectly responsive across desktop, tablet, and mobile devices.
- **Breaking News Bar**: Animated marquee with live headlines and links.
- **Full Coverage Across 12 Categories**:
  - Automobile News, Cars, Bikes, Electric Vehicles (EV), Reviews, Motorsport, Technology, Industry, Upcoming Vehicles, Tips & Guides, Accessories, Auto Events.
- **Editorial Experience**:
  - Full article view with reading time, view counter, responsive image galleries, pull quotes, interactive tag pills, and author bios.
  - Multi-platform social sharing (Facebook, X / Twitter, WhatsApp, copy link).
  - Reader commentary system with moderation support.
- **Search & Discovery**:
  - Instant full-screen search overlay with live suggestion keywords.
  - Dedicated search results page with full-text search.
- **Sidebar & Widgets**:
  - Top trending stories with ranking badges.
  - Categorized article counters.
  - Embedded newsletter subscription.
- **Custom Pages**: Contact form with inquiry categorization, Advertise with Us, Privacy Policy, Terms & Conditions, Disclaimer.

### Content Management System (CMS)
- **Admin Dashboard**: Real-time stats (Total Articles, Published, Pending, Views, Inquiries, Subscribers) and quick-action cards.
- **Article Manager**: Create, edit, schedule, publish, and delete articles with rich text editing, slugs, and SEO meta tags.
- **Taxonomy Management**: Categories and tags with customizable brand colors and icons.
- **Media Library**: Upload and manage media assets with Cloudinary integration.
- **Homepage Layout Controller**: Customize featured slots (`hero_main`, secondary stories, review spotlights).
- **Advertisement Manager**: Manage banner placements (header, sidebar, in-article).
- **Inquiry Inbox**: Receive, filter, and respond to reader and press contact messages.
- **User Role Management**: Role-based access control (Super Admin, Editor, Author).

---

## Tech Stack

- **Runtime**: Node.js
- **Server**: Express.js, express-ejs-layouts
- **Database**: PostgreSQL (Aiven Cloud / Local / Neon / Supabase)
- **Session Store**: connect-pg-simple
- **Media**: Cloudinary & Multer
- **Styling**: Vanilla CSS3 (Custom design system with CSS custom properties)
- **Security**: Helmet, bcrypt, express-session, sanitize-html

---

## Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/dark-pixels/motoer-times.git
cd motoer-times
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Configuration
Copy the example environment file:
```bash
cp .env.example .env
```
Fill in your database credentials and optional Cloudinary credentials in `.env`.

### 4. Database Setup & Seed
Initialize the database tables and seed initial categories, authors, and articles:
```bash
node database/init.js
node database/seed_articles.js
```

### 5. Start the Server
```bash
npm start
# or for development with auto-reload:
npm run dev
```

The application will be accessible at:
- **Public Magazine**: `http://localhost:3000`
- **Admin Dashboard**: `http://localhost:3000/admin`

---

## Default Admin Credentials

- **Email**: `admin@motortimes.com`
- **Password**: `MotorTimes@2026`

---

## License

MIT License. Copyright © 2026 Motor Times. All Rights Reserved.
