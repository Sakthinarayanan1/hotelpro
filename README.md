# HotelPro — Catalogue Module

Interactive prototype of **Module 1: Catalogue** for a hotel inventory management system.

## Tech Stack

- **Next.js 14** (App Router)
- **Tailwind CSS** + custom shadcn/ui-style components
- **Framer Motion** for animations
- **Zustand** for state
- **TanStack Table** ready (tables use native markup for simplicity)
- **Recharts** for consumption trend charts
- **Lucide React** icons

## Screens (all 8 implemented)

| Code | Screen | Route |
|------|--------|-------|
| C1 | Catalogue Browser | `/` |
| C2 | Item Detail | `/item/[id]` |
| C3 | Product Editor | `/edit/[id]` |
| C4 | Add Item | `/add-item` |
| C5 | Categories & Sub-categories | `/categories` |
| C6 | Pack Factor Queue | `/pack-factor` |
| C7 | Suggested Additions | `/suggested` |
| C8 | Merge Items | `/merge` |

## Getting Started

```bash
cd hotelpro
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Features

- Collapsible category tree with live search & filters
- Role switcher (Admin / Purchase Manager / Store Keeper)
- Full CRUD for items (admin)
- Search-first add flow with duplicate warnings
- Category management (add, rename, hide, purchase type, reorder level)
- Pack factor resolution queue
- Bulk accept/skip suggested items
- Side-by-side merge with confirmation dialog
- Responsive layout and micro-animations

## Data

Mock data includes:

- 18 categories with sub-categories
- ~100+ items with packs, brands, vendors, stock, costs
- Suggested additions, merge candidates, pack-factor issues

All state is client-side via Zustand (resets on refresh).
