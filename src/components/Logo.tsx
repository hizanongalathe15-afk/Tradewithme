/**
 * Reusable animated TradeLogger logo.
 * Uses the branded favicon mark with a subtle heartbeat/roll animation.
 */
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <div
      className="tl-brand-mark relative grid place-items-center overflow-hidden rounded-full border border-[color:var(--primary)]/20 bg-[color:var(--card)] shadow-[0_0_40px_rgba(34,211,238,0.16)]"
      style={{ width: size, height: size }}
      aria-label="TradeLogger logo"
    >
      <img
        src="/android-chrome-192x192.png"
        alt="TradeLogger logo"
        className="block h-full w-full rounded-full object-cover"
        style={{ width: size * 0.85, height: size * 0.85 }}
      />
    </div>
  );
}