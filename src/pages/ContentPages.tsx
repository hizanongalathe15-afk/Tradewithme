import ContentPage from '../components/ContentPage';
import api from '../lib/api';
import { useEffect, useState } from 'react';

function Block({ title, body }: { title: string; body: string }) {
  return (
    <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-6">
      <h2 className="text-lg font-semibold text-[color:var(--foreground)]">{title}</h2>
      <p className="mt-2 text-sm leading-7 text-[color:var(--muted-foreground)]">{body}</p>
    </section>
  );
}

export function FeaturesPage() {
  return (
    <ContentPage eyebrow="Product" title="Features built for live MT5 desks" subtitle="Sync, analyze, and get alerted without leaving your trading workflow.">
      <Block title="Live trade sync" body="Every fill, close, and heartbeat streams into your private workspace within seconds." />
      <Block title="Risk radar" body="Daily loss limits, drawdown, margin warnings, and VaR views that stay readable." />
      <Block title="Multi-terminal" body="Connect as many MT5 desks as you need — each keyed, rotatable, and revocable." />
    </ContentPage>
  );
}

export function HowItWorksPage() {
  return (
    <ContentPage eyebrow="Product" title="How TradeWithMe works" subtitle="Three steps from empty chart to living journal.">
      <Block title="1. Create a connection" body="Generate a Connection ID and API key from the Connections page." />
      <Block title="2. Attach the EA" body="Drop TradeWithMe.mq5 on a chart, paste credentials, enable Algo Trading + WebRequest." />
      <Block title="3. Watch it stream" body="History syncs on launch; live deals and alerts keep your dashboard current." />
    </ContentPage>
  );
}

export function PricingPage() {
  return (
    <ContentPage eyebrow="Product" title="Simple pricing" subtitle="Start free while you wire your terminals. Upgrade when your desk grows.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Block title="Starter" body="Personal journaling, 1 connection, desktop alerts — free while in beta." />
        <Block title="Pro desk" body="Unlimited connections, shared links, priority sync. Talk to us for team seats." />
      </div>
    </ContentPage>
  );
}

export function ChangelogPage() {
  return (
    <ContentPage eyebrow="Product" title="Changelog" subtitle="What shipped recently across the TradeWithMe workspace.">
      <Block title="Session + QR sign-in" body="Approve desktop login from another signed-in device with a live QR challenge." />
      <Block title="Universal currency" body="USD, KES and more — pick once, see it everywhere money is shown." />
      <Block title="Avatar uploads" body="Profile photos now persist reliably across local and hosted deploys." />
    </ContentPage>
  );
}

export function DownloadsPage() {
  return (
    <ContentPage eyebrow="Product" title="Downloads" subtitle="Grab the MetaTrader 5 expert advisor and get syncing.">
      <Block title="TradeWithMe.mq5" body="Attach to any chart after creating a connection. Requires Algo Trading and an allowed WebRequest URL." />
    </ContentPage>
  );
}

export function AboutPage() {
  return (
    <ContentPage eyebrow="Company" title="About TradeWithMe" subtitle="We build calm trading infrastructure for people who live in MetaTrader.">
      <Block title="Our focus" body="Reliable sync, honest analytics, and alerts that respect quiet hours." />
    </ContentPage>
  );
}

export function CustomersPage() {
  return (
    <ContentPage eyebrow="Company" title="Customers" subtitle="Independent traders and small desks who want a single source of truth for MT5.">
      <Block title="Built with traders" body="Every screen is shaped around the moments after a fill — not vanity dashboards." />
    </ContentPage>
  );
}

export function CareersPage() {
  return (
    <ContentPage eyebrow="Company" title="Careers" subtitle="We hire carefully. If you love trading systems and calm UX, say hello.">
      <Block title="Open roles" body="No active openings right now — email careers@tradelogger.app with a short note and portfolio." />
    </ContentPage>
  );
}

export function StatusPage() {
  const [health, setHealth] = useState<{ ok: boolean; db: boolean; latency?: number } | null>(null);
  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ ok: false, db: false }));
  }, []);
  return (
    <ContentPage eyebrow="Company" title="System status" subtitle="Live availability for the TradeWithMe API and database.">
      <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-6">
        <div className="flex items-center gap-2 text-sm font-mono">
          <span className={`h-2.5 w-2.5 rounded-full ${health?.ok && health.db ? 'bg-[color:var(--profit)]' : 'bg-[color:var(--loss)]'}`} />
          {health == null ? 'Checking…' : health.ok && health.db ? 'All systems operational' : 'Degraded — investigating'}
        </div>
        {health?.latency != null && (
          <p className="mt-3 text-sm text-[color:var(--muted-foreground)]">API latency {health.latency}ms</p>
        )}
      </section>
    </ContentPage>
  );
}

export function SecurityPage() {
  return (
    <ContentPage eyebrow="Resources" title="Security" subtitle="Keys hashed at rest, JWT sessions, rotatable connection credentials.">
      <Block title="API keys" body="MT5 keys are stored as SHA-256 hashes and can be rotated instantly from Connections." />
      <Block title="Sessions" body="Each login creates a revocable session with device and location metadata." />
    </ContentPage>
  );
}

export function ApiDocsPage() {
  return (
    <ContentPage eyebrow="Resources" title="API docs" subtitle="Dashboard JWT routes and MT5 connection-key endpoints.">
      <Block title="Auth" body="POST /api/auth/login · Bearer tokens on dashboard routes · X-Connection-Id + X-Api-Key for EA traffic." />
      <Block title="Core reads" body="GET /api/summary, /api/deals, /api/live-status, /api/notifications, /api/sessions." />
    </ContentPage>
  );
}

export function ReleaseNotesPage() {
  return (
    <ContentPage eyebrow="Resources" title="Release notes" subtitle="Highlights from the latest TradeWithMe builds.">
      <Block title="Workspace polish" body="Theme-aware navigation, circular boot loader, swipeable alerts, and accessibility toggles." />
    </ContentPage>
  );
}

export function FaqPage() {
  return (
    <ContentPage eyebrow="Resources" title="FAQ" subtitle="Quick answers for connecting MT5 and reading your journal.">
      <Block title="Why no deals?" body="Confirm Algo Trading, WebRequest whitelist, and a recent heartbeat on Connections." />
      <Block title="Can I use KES?" body="Yes — open the currency picker in Settings or the top bar and choose KES." />
    </ContentPage>
  );
}

export function PrivacyPage() {
  return (
    <ContentPage eyebrow="Legal" title="Privacy policy" subtitle="We store trading data you sync and account details needed to run the service.">
      <Block title="Data we keep" body="Account profile, MT5 heartbeats/deals you send, alert settings, and session metadata." />
      <Block title="Control" body="Revoke share links, rotate keys, and sign out other devices anytime from Settings." />
    </ContentPage>
  );
}

export function TermsPage() {
  return (
    <ContentPage eyebrow="Legal" title="Terms of service" subtitle="Use TradeWithMe responsibly. It is a journaling tool, not investment advice.">
      <Block title="Acceptable use" body="Do not share API keys publicly or attempt to access another trader’s private data." />
    </ContentPage>
  );
}

export function CookiesPage() {
  return (
    <ContentPage eyebrow="Legal" title="Cookie policy" subtitle="We use local storage for session tokens, theme, currency, and accessibility prefs.">
      <Block title="Essential storage" body="Authentication tokens and preference keys stay on your device so refresh keeps you signed in." />
    </ContentPage>
  );
}

export function DataProcessingPage() {
  return (
    <ContentPage eyebrow="Legal" title="Data processing" subtitle="How TradeWithMe processes trading telemetry you choose to sync.">
      <Block title="Purpose" body="Compute analytics, drive alerts, and show your history across devices you authorize." />
    </ContentPage>
  );
}
