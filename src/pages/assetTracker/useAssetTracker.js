// Asset Tracker - shared data hook. Loads the sample seed (always) plus a
// live Firestore snapshot of the user's own assets / tracked / saved sets.
// Exposes helper actions used by every view.
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  sampleAssets,
  subscribeUserAssets,
  subscribeTracked,
  subscribeSaved,
  toggleTracked,
  toggleSaved,
  deleteUserAsset,
} from '../../services/assetTracker';

export default function useAssetTracker() {
  const { currentUser } = useAuth();
  const toast = useToast();

  const [userAssets, setUserAssets] = useState([]);
  const [tracked, setTracked] = useState([]);
  const [saved, setSaved] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const uid = currentUser?.uid;

  useEffect(() => {
    if (!uid) {
      setUserAssets([]);
      setTracked([]);
      setSaved([]);
      return undefined;
    }
    const unsubA = subscribeUserAssets(uid, (snap) =>
      setUserAssets(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubT = subscribeTracked(uid, (snap) =>
      setTracked(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubS = subscribeSaved(uid, (snap) =>
      setSaved(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => {
      unsubA();
      unsubT();
      unsubS();
    };
  }, [uid]);

  // Seed is always present (labelled Sample); user assets layer on top.
  const assets = useMemo(() => [...sampleAssets(), ...userAssets], [userAssets]);

  const trackedIds = useMemo(() => new Set(tracked.map((t) => t.assetId)), [tracked]);
  const savedIds = useMemo(() => new Set(saved.map((s) => s.assetId)), [saved]);

  const isTracked = (a) => trackedIds.has(a.id);
  const isSaved = (a) => savedIds.has(a.id);

  async function runToggle(fn) {
    if (!currentUser?.uid) {
      toast.info('Sign in to save your tracking.');
      return;
    }
    setBusyId('t');
    try {
      return await fn();
    } catch {
      toast.error('Action failed.');
      return null;
    } finally {
      setBusyId(null);
    }
  }

  function handleTrack(asset) {
    return runToggle(async () => {
      const res = await toggleTracked(currentUser.uid, asset);
      toast.success(res.tracked ? 'Now tracking this asset.' : 'Removed from tracking.');
      return res;
    });
  }

  function handleSave(asset) {
    return runToggle(async () => {
      const res = await toggleSaved(currentUser.uid, asset);
      // don't gate on sign-in twice
      toast.success(res.saved ? 'Saved to your collection.' : 'Removed from collection.');
      return res;
    });
  }

  function handleRemove(asset) {
    if (!asset?.id || asset.sample || !uid) {
      toast.info('Sample rows cannot be removed.');
      return;
    }
    return runToggle(async () => {
      await deleteUserAsset(uid, asset.id);
      toast.success('Asset removed.');
    });
  }

  return {
    uid,
    assets,
    userAssets,
    tracked,
    saved,
    isTracked,
    isSaved,
    busyId,
    handleTrack,
    handleSave,
    handleRemove,
    signInRequired: !currentUser?.uid,
  };
}