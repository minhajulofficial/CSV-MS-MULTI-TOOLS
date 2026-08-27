const { getDb } = require('../_lib/firebaseAdmin');

module.exports = async (req, res) => {
  if (req.headers['x-vercel-cron'] !== '1' && req.headers['authorization'] !== `Bearer ${process.env.CRON_SECRET}`) {
    if (process.env.CRON_SECRET) return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const db = getDb();
    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 86400000);
    const in3 = new Date(now.getTime() + 3 * 86400000);
    const in1 = new Date(now.getTime() + 1 * 86400000);
    // Find subscriptions expiring in 7, 3, 1 days
    const snap = await db.collection('subscriptions').where('status', 'in', ['active', 'expiring_soon']).get();
    let sent = 0;
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      if (data.isLifetime) continue;
      const endAt = data.endAt?.toDate ? data.endAt.toDate() : data.endAt ? new Date(data.endAt) : null;
      if (!endAt) continue;
      const diffDays = Math.ceil((endAt - now) / 86400000);
      if (![7,3,1].includes(diffDays)) continue;
      // Dedupe: check if reminder already sent for this diff
      const eventId = `${docSnap.id}_${diffDays}d`;
      const eventRef = db.collection('subscription_events').doc(eventId);
      const existing = await eventRef.get();
      if (existing.exists) continue;
      await eventRef.set({
        subscriptionId: docSnap.id,
        userId: data.userId,
        type: 'reminder_sent',
        daysBefore: diffDays,
        at: new Date(),
      });
      // TODO: send email via src/services/emailService or dashboard notification
      sent++;
    }
    return res.status(200).json({ ok: true, sent });
  } catch (e) {
    console.error('subscription-reminders cron failed', e);
    return res.status(500).json({ error: e.message });
  }
};
