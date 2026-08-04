import { useEffect } from 'react';
import { useNotifications } from '../lib/NotificationContext';

const BRAND_ICON_URL = '/android-chrome-192x192.png';
const BADGE_LINK_ID = 'tradelogger-notification-favicon';
const BASE_TITLE = 'TradeLogger — Multi-User MT5 Trade Journal';

function setDocumentTitle(count: number) {
  document.title = count > 0
    ? `(${count > 99 ? '99+' : count}) ${BASE_TITLE}`
    : BASE_TITLE;
}

async function drawFaviconBadge(count: number) {
  const existingBadge = document.getElementById(BADGE_LINK_ID);
  if (count <= 0) {
    existingBadge?.remove();
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Start with the configured TradeLogger logo. Never replace it with a
  // generated "TL" placeholder when an unread-alert badge is needed.
  const logo = new Image();
  logo.src = BRAND_ICON_URL;
  await logo.decode();
  ctx.drawImage(logo, 0, 0, 64, 64);

  const radius = 15;
  const x = 51;
  const y = 13;
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = count > 9 ? 'bold 13px sans-serif' : 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(count > 99 ? '99+' : String(count), x, y + 1);

  const link = existingBadge instanceof HTMLLinkElement ? existingBadge : document.createElement('link');
  link.id = BADGE_LINK_ID;
  link.rel = 'icon';
  link.type = 'image/png';
  link.href = canvas.toDataURL('image/png');
  if (!link.parentNode) document.head.appendChild(link);
}

export default function FaviconBadge() {
  const { unreadCount } = useNotifications();

  useEffect(() => {
    setDocumentTitle(unreadCount);
    void drawFaviconBadge(unreadCount).catch(() => {
      // The title remains an accessible real-time count if canvas favicons
      // are unavailable in the browser.
    });
  }, [unreadCount]);

  return null;
}
