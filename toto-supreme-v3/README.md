# Supreme Toto 6/58 — Statistical Analyzer

> ⚠️ **Disclaimer**: Lottery draws are random. This tool analyses historical data only and **cannot guarantee winning results.** Use for educational and entertainment purposes only.

## Features

| Page | What it does |
|------|-------------|
| **Overview** | Latest draw, hot/cold/overdue numbers, pattern summary |
| **History** | Full draw table with search by draw number or contained number |
| **Statistics** | Frequency chart, heatmap, odd/even, pairs, triples, gap analysis, overdue |
| **Prediction** | 5 strategy modes × 5–20 generated sets with confidence scores |
| **Backtest** | Test the model against past draws, draw-by-draw match distribution |

## Prediction Modes

| Mode | Strategy |
|------|---------|
| Conservative | Picks historically frequent numbers |
| Aggressive | Targets overdue and cold numbers |
| Balanced | Optimises odd/even + low/high balance across all metrics |
| Overdue | Focuses on numbers absent the longest |
| Random | Pure random benchmark |

## Scoring Model

Each generated set is scored 0–100 across 6 dimensions:
- Frequency score (25 pts)
- Recency score — last 30 draws (20 pts)
- Overdue score (20 pts)
- Pair compatibility score (15 pts)
- Balance score — odd/even, low/high (10 pts)
- Uniqueness — avoids birthday bias 1–31 (10 pts)

## Tech Stack

- **Frontend**: Next.js 15 (App Router)
- **Database**: Supabase (PostgreSQL + materialized views)
- **Charts**: Recharts
- **Deployment**: Vercel
- **Cron**: Mon/Wed/Sat 10am — auto-scrapes Sports Toto

## Setup

```bash
# 1. Clone and install
npm install

# 2. Add environment variables
cp .env.example .env.local
# Fill in your Supabase URL and anon key

# 3. Run locally
npm run dev
```

## Environment Variables

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
CRON_SECRET=your-secret
```

## Adding Real Data

Click "Fetch latest draws" in the sidebar to run the scraper. If scraping fails (due to site structure changes), add draws manually in the Supabase dashboard → Table Editor → `draws` table.

Official source: https://www.sportstoto.com.my/results_past.asp
