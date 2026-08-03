const { getPrisma } = require('./db');

/**
 * Insert an in-app notification for a user (best-effort).
 */
async function pushNotification({ userId, type, title, body, severity = 'info', data = {} }) {
  try {
    const prisma = getPrisma();
    await prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        severity,
        data: data || undefined,
      },
    });
  } catch (err) {
    console.warn('pushNotification failed:', err.message);
  }
}

/**
 * Evaluate alert conditions against a heartbeat + connection + settings.
 * Returns an array of { type, title, body, severity } to push.
 */
async function evaluateAlerts({ connection, user, heartbeat, settings }) {
  const alerts = [];
  if (!settings) return alerts;

  const s = settings;

  // Margin level warning
  if (s.notifyMargin && heartbeat.account.marginLevel != null) {
    const marginPct = Number(heartbeat.account.marginLevel);
    if (marginPct > 0 && marginPct < Number(s.marginWarningPct || 200)) {
      alerts.push({
        type: 'margin',
        title: 'Margin level warning',
        body: `Margin level is ${marginPct.toFixed(1)}% (below ${s.marginWarningPct}%).`,
        severity: 'warning',
      });
    }
  }

  // Equity drop (compare against balance)
  if (s.notifyDrawdown && heartbeat.account.equity != null && heartbeat.account.balance != null) {
    const balance = Number(heartbeat.account.balance) || 0;
    const equity = Number(heartbeat.account.equity) || 0;
    if (balance > 0) {
      const dropPct = ((balance - equity) / balance) * 100;
      if (dropPct >= Number(s.equityDropPct || 5)) {
        alerts.push({
          type: 'drawdown',
          title: 'Equity drawdown alert',
          body: `Equity is ${dropPct.toFixed(1)}% below balance (limit ${s.equityDropPct}%).`,
          severity: 'warning',
        });
      }
    }
  }

  // MT5 disconnect
  if (s.notifyDisconnect) {
    const lastHeartbeat = connection.lastHeartbeat
      ? new Date(connection.lastHeartbeat).getTime() / 1000
      : 0;
    const now = Date.now() / 1000;
    if (lastHeartbeat > 0 && now - lastHeartbeat > 120) {
      alerts.push({
        type: 'mt5_disconnect',
        title: 'MT5 disconnected',
        body: `No heartbeat from ${connection.name} for over 2 minutes.`,
        severity: 'critical',
      });
    }
  }

  return alerts;
}

/**
 * Load a user's notification settings (or defaults).
 */
async function getSettings(userId) {
  const prisma = getPrisma();
  const settings = await prisma.settings.findUnique({
    where: { userId },
  });
  return settings || null;
}

module.exports = { pushNotification, evaluateAlerts, getSettings };
