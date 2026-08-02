# TradeLogger — Site Modernization TODO

## 1. Theme system (light/dark)
- [ ] tailwind.config.js — add `darkMode:'class'`
- [ ] src/lib/ThemeContext.tsx — theme provider (auto-detect + persist + class toggle)
- [ ] src/components/ThemeToggle.tsx — sun/moon button
- [ ] src/index.css — theme transitions + light-mode surface overrides for dashboard
- [ ] Wrap app in ThemeProvider (main.tsx)

## 2. Landing page — modern immersive SaaS
- [ ] VortxLab-style CSS (btn-cut octagonal buttons, anim-stagger, fadeUp, entropy orbs)
- [ ] Background video hero + overlay grid
- [ ] Sticky glass nav (links, search trigger, theme toggle, CTA, mobile menu)
- [ ] Hero headline + CTAs + live stat chips + dashboard mockup
- [ ] Trusted-by marquee strip
- [ ] Features grid (12 animated cards)
- [ ] How-it-works 3 steps
- [ ] Live metrics counters
- [ ] Testimonials
- [ ] Pricing (3 tiers)
- [ ] FAQ accordion
- [ ] CTA banner
- [ ] SiteFooter (Figma-style mega footer)

## 3. Reusable components
- [ ] src/components/SearchDialog.tsx — Cmd/Ctrl+K global search modal
- [ ] src/components/SiteFooter.tsx — mega footer (columns, socials, newsletter, status)

## 4. New pages
- [ ] src/pages/Contact.tsx — contact form + info cards (posts to /api/contact)
- [ ] src/pages/Help.tsx — searchable help center (categories, articles, FAQ)
- [ ] main.tsx — add /contact + /help routes

## 5. Backend
- [ ] api/index.js — add public POST /api/contact route
- [ ] supabase/schema.sql — contact_messages table + realtime publication

## 6. Real-time (Supabase Realtime)
- [ ] src/lib/realtime.ts — postgres_changes hooks (notifications, connections, deals)
- [ ] Dashboard — live unread badge, connection pulse, refetch on deal insert
- [ ] Notifications — live push into list
- [ ] schema.sql — add tables to supabase_realtime publication

## 7. Dashboard light-mode + polish
- [ ] Layout.tsx — app-surface class, theme toggle, footer, light bg
- [ ] AuthPage / public pages — dark: variants
- [ ] Connections/Settings/Analytics — light-mode surface overrides
- [ ] Analytics — animated charts + auto-refresh (motion)

## 8. Verify & deploy
- [ ] npm test — all pass
- [ ] npm run build — clean
- [ ] Re-run new SQL in Supabase (contact_messages + realtime)
- [ ] vercel --prod redeploy
- [ ] Verify /api/health + realtime live on https://tradelogger-web.vercel.app

