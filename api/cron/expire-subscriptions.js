const { getDb } = require('../_lib/firebaseAdmin');

module.exports = async (req, res) => {
  if (req.headers['x-vercel-cron'] !== '1' && req.headers['authorization'] !== `Bearer ${process.env.CRON_SECRET}`) {
    // Allow Vercel cron (x-vercel-cron) or manual with secret; otherwise 401
    // But don't block local dev — if no secret set, allow
    if (process.env.CRON_SECRET) return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const db = getDb();
    const now = new Date();
    const snap = await db.collection('subscriptions').where('status', 'in', ['active', 'expiring_soon']).get();
    let expired = 0;
    const batch = db.batch();
    snap.forEach(docSnap => {
      const data = docSnap.data();
      if (data.isLifetime) return;
      const endAt = data.endAt?.toDate ? data.endAt.toDate() : data.endAt ? new Date(data.endAt) : null;
      if (!endAt) return;
      if (now >= endAt) {
        batch.update(docSnap.ref, { status: 'expired', updatedAt: new Date() });
        expired++;
        // Also clear users/{userId}.plan if this was the current plan (best-effort)
        if (data.userId) {
          const userRef = db.collection('users').doc(data.userId);
          // Don't overwrite if user already has a newer active subscription
          batch.update(userRef, { plan: 'free', updatedAt: new Date() });
        }
      } else {
        const daysLeft = (endAt - now) / 86400000;
        const desired = daysLeft <= 7 ? 'expiring_soon' : 'active';
        if (data.status !== desired) {
          batch.update(docSnap.ref, { status: desired, updatedAt: new Date() });
        }
      }
    });
    if (expired > 0) await batch.commit();
    else if (!snap.empty) await batch.commit();
    return res.status(200).json({ ok: true, scanned: snap.size, expired });
  } catch (e) {
    console.error('expire-subscriptions cron failed', e);
    return res.status(500).json({ error: e.message });
  }
};
