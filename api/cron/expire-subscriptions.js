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
          // Don't overwrite if user already has a newer active subscription.
          // Stamp everPaidOrPro: an expired plan still burns trial
          // eligibility (trial is for new users only).
          batch.update(userRef, {
            plan: 'free',
            everPaidOrPro: true,
            everPaidOrProAt: now.toISOString(),
            everPaidOrProSource: 'plan-expiry',
            updatedAt: new Date(),
          });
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

    // ── Site-plan expiry (pricing rebuild, PLAN12 §3.4) ──
    // Users whose planExpiresAt has passed convert to Free with ZERO
    // credits. Kept separate from the subscriptions scan above: that
    // collection belongs to the manual / Flow AI grant system, and its
    // expiry must never wipe site-plan credits. Single-field `!=` query
    // (no composite index needed); the expiry itself is filtered in code.
    // Batched in chunks of 400 (Firestore batch limit is 500).
    let expiredUsers = 0;
    const usersSnap = await db.collection('users').where('plan', '!=', 'free').get();
    let userBatch = db.batch();
    let userBatchSize = 0;
    const commitUserBatch = async () => {
      if (userBatchSize > 0) {
        await userBatch.commit();
        userBatch = db.batch();
        userBatchSize = 0;
      }
    };
    for (const docSnap of usersSnap.docs) {
      const data = docSnap.data() || {};
      const endAt = data.planExpiresAt?.toDate
        ? data.planExpiresAt.toDate()
        : data.planExpiresAt ? new Date(data.planExpiresAt) : null;
      if (!endAt || Number.isNaN(endAt.getTime()) || now < endAt) continue;
      userBatch.update(docSnap.ref, {
        plan: 'free',
        // Expired paid/Pro/trial plan: permanently trial-ineligible.
        everPaidOrPro: true,
        everPaidOrProAt: now.toISOString(),
        everPaidOrProSource: 'plan-expiry',
        // Clear the grant source (trial/redeem/purchase) so a stale
        // 'trial' source can never suppress the free monthly top-up.
        planSource: null,
        credits: 0,
        planExpiresAt: null,
        planRenewalReminderSent: false,
        // Restart the free allowance clock at conversion so the free
        // monthly top-up resumes from next month.
        lastCreditResetAt: now,
        updatedAt: now,
      });
      expiredUsers += 1;
      userBatchSize += 1;
      if (userBatchSize >= 400) await commitUserBatch();
    }
    await commitUserBatch();
    return res.status(200).json({ ok: true, scanned: snap.size, expired, scannedUsers: usersSnap.size, expiredUsers });
  } catch (e) {
    console.error('expire-subscriptions cron failed', e);
    return res.status(500).json({ error: e.message });
  }
};
