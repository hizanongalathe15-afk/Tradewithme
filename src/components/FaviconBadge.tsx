import { useEffect } from 'react';
import { useNotifications } from '../lib/NotificationContext';

function drawFaviconBadge(count: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#060b16';
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.lineTo(60, 20);
  ctx.lineTo(60, 44);
  ctx.lineTo(32, 60);
  ctx.lineTo(4, 44);
  ctx.lineTo(4, 20);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TL', 32, 32);

  if (count > 0) {
    const radius = 14;
    const x = 52;
    const y = 12;
    ctx.fillStyle = count > 10 ? '#f85149' : '#3fb950';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(count > 99 ? '99+' : String(count), x, y + 1);
  }

  const link = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (link) {
    link.href = canvas.toDataURL('image/png');
  } else {
    const newLink = document.createElement('link');
    newLink.rel = 'icon';
    newLink.href = canvas.toDataURL('image/png');
    document.head.appendChild(newLink);
  }
}

export default function FaviconBadge() {
  const { unreadCount } = useNotifications();

  useEffect(() => {
    drawFaviconBadge(unreadCount);
  }, [unreadCount]);

  return null;
}
