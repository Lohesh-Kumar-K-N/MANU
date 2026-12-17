import React, { useState } from 'react';
import {
  Mail,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Unplug,
  ShieldAlert,
  Info,
} from 'lucide-react';
import {
  clearInMemoryGmailToken,
  connectSeparateGmailAccount,
  getInMemoryGmailEmail,
  getInMemoryGmailToken,
  GMAIL_SCOPES,
} from '../firebase';
import { fetchConnectedGmailProfile, syncGmailInboxApi } from '../services/apiClient';
import { saveSyncedComplaints, updateGmailConnectionDoc } from '../services/firestoreService';
import { ComplaintDoc, GmailConnectionDoc, SystemHealthInfo } from '../types';

interface GmailIntegrationViewProps {
  uid: string;
  loginEmail: string;
  gmailConnection: GmailConnectionDoc | null;
  existingComplaints: ComplaintDoc[];
  systemHealth: SystemHealthInfo | null;
  autoSyncActive: boolean;
  onToggleAutoSync: (val: boolean) => void;
  onDataChanged: () => Promise<void>;
}

export const GmailIntegrationView: React.FC<GmailIntegrationViewProps> = ({
  uid,
  loginEmail,
  gmailConnection,
  existingComplaints,
  systemHealth,
  autoSyncActive,
  onToggleAutoSync,
  onDataChanged,
}) => {
  const [syncQuery, setSyncQuery] = useState(gmailConnection?.syncQuery || 'in:inbox');
  const [maxResults, setMaxResults] = useState(15);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  const hasLiveToken = Boolean(getInMemoryGmailToken());
  const sessionGmailEmail = getInMemoryGmailEmail() || gmailConnection?.gmailEmail || '';

  const handleConnectGmail = async () => {
    setBusy(true);
    setError(null);
    setSyncSummary(null);
    try {
      const { selectedEmail } = await connectSeparateGmailAccount();
      const profile = await fetchConnectedGmailProfile();
      await updateGmailConnectionDoc(uid, {
        gmailEmail: profile.gmailEmail || selectedEmail,
        status: 'connected',
        scopes: [...GMAIL_SCOPES],
        lastError: '',
      });
      await onDataChanged();
      setSyncSummary(
        `Connected Gmail mailbox ${profile.gmailEmail} (separate from officer login ${loginEmail}).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      await updateGmailConnectionDoc(uid, {
        status: 'error',
        lastError: msg.slice(0, 480),
      }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    setError(null);
    setSyncSummary(null);
    try {
      if (!getInMemoryGmailToken()) {
        throw new Error(
          'Your Gmail session access token is not loaded in memory (or expired). Click "Connect / Re-authorize Gmail" to authorize this session.'
        );
      }

      const existingIds = existingComplaints.map((c) => c.gmailMessageId);
      const res = await syncGmailInboxApi({
        query: syncQuery,
        maxResults,
        existingIds,
      });

      const savedCount = await saveSyncedComplaints(uid, res.newMessages);
      const totalImported = (gmailConnection?.importedCount || 0) + savedCount;

      await updateGmailConnectionDoc(uid, {
        gmailEmail: res.profile.emailAddress,
        status: 'connected',
        lastSyncAt: new Date().toISOString(),
        importedCount: totalImported,
        lastError: '',
        syncQuery,
      });

      await onDataChanged();
      setSyncSummary(
        `Synced ${savedCount} new message(s) from ${res.profile.emailAddress}. Skipped ${res.skippedDuplicates} previously imported message(s).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      if (msg.toLowerCase().includes('401') || msg.toLowerCase().includes('invalid credentials')) {
        clearInMemoryGmailToken();
      }
      await updateGmailConnectionDoc(uid, {
        status: 'error',
        lastError: msg.slice(0, 480),
      }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    setSyncSummary(null);
    try {
      clearInMemoryGmailToken();
      onToggleAutoSync(false);
      await updateGmailConnectionDoc(uid, {
        gmailEmail: '',
        status: 'disconnected',
        scopes: [],
        lastError: '',
      });
      await onDataChanged();
      setSyncSummary('Gmail connection cleared from this workspace.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          Gmail Integration &amp; Mailbox Sync
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Connect any Google Gmail mailbox independently of your CivicPulse officer login.
        </p>
      </div>

      {/* Account Separation Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-5 border-b border-slate-100">
          <div>
            <p className="text-xs font-medium text-slate-500">CivicPulse Officer Login</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">{loginEmail}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifies your isolated workspace &amp; audit trail.
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500">Connected Gmail Mailbox</p>
            <p className="text-sm font-semibold text-slate-900 mt-1">
              {sessionGmailEmail || 'Not connected'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {gmailConnection?.status === 'connected' && hasLiveToken
                ? 'Active OAuth token held in memory for this session'
                : gmailConnection?.status === 'connected' && !hasLiveToken
                ? 'Previously linked — re-authorize to load fresh OAuth token'
                : 'Click Connect Gmail Account to pick any Google inbox'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Connection Status</p>
            <p className="font-medium text-slate-900 mt-0.5 capitalize">
              {gmailConnection?.status || 'disconnected'}
              {gmailConnection?.status === 'connected' && !hasLiveToken ? ' (token expired / refresh needed)' : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Last Successful Sync</p>
            <p className="font-mono-num text-slate-900 mt-0.5 text-xs">
              {gmailConnection?.lastSyncAt
                ? new Date(gmailConnection.lastSyncAt).toLocaleString()
                : 'Never'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Imported Messages</p>
            <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
              {gmailConnection?.importedCount ?? 0}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!error && gmailConnection?.lastError && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Last recorded sync error: {gmailConnection.lastError}</span>
          </div>
        )}

        {syncSummary && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{syncSummary}</span>
          </div>
        )}

        {/* Sync Controls */}
        <div className="pt-2 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Gmail Search Filter (Optional)
              </label>
              <input
                type="text"
                value={syncQuery}
                onChange={(e) => setSyncQuery(e.target.value)}
                placeholder="e.g. in:inbox OR subject:(complaint OR water OR road)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Messages Per Sync
              </label>
              <select
                value={maxResults}
                onChange={(e) => setMaxResults(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value={5}>5 messages</option>
                <option value={15}>15 messages</option>
                <option value={25}>25 messages</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleConnectGmail}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <Mail className="w-4 h-4" />
              {gmailConnection?.status === 'connected'
                ? 'Connect / Switch Gmail Account'
                : 'Connect Gmail Account'}
            </button>

            <button
              type="button"
              disabled={busy || !hasLiveToken}
              onClick={handleSyncNow}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              Sync Now
            </button>

            {gmailConnection?.status !== 'disconnected' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDisconnect}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <Unplug className="w-4 h-4" />
                Disconnect Gmail
              </button>
            )}
          </div>

          <label className="flex items-center gap-2.5 pt-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSyncActive}
              disabled={!hasLiveToken}
              onChange={(e) => onToggleAutoSync(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span>
              Enable active-session periodic sync (polls every 5 minutes while this browser tab remains signed in and authorized)
            </span>
          </label>
        </div>
      </div>

      {/* Honest OAuth Scope & Background Sync Disclosure */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-slate-900">
          <Info className="w-4 h-4 text-slate-600" />
          <h2 className="text-sm font-semibold">
            Synchronization Architecture &amp; Google OAuth Verification Requirements
          </h2>
        </div>

        <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
          <p>
            <strong className="text-slate-900">Scopes requested:</strong>{' '}
            <code className="font-mono-num bg-slate-100 px-1 py-0.5 rounded">gmail.readonly</code> (to fetch incoming emails without altering or deleting your mailbox) and{' '}
            <code className="font-mono-num bg-slate-100 px-1 py-0.5 rounded">gmail.send</code> (triggered strictly after explicit human approval in Review &amp; Routing).
          </p>
          <p>
            <strong className="text-slate-900">Interactive Session Sync vs. Unattended Background Sync:</strong>{' '}
            {systemHealth?.oauthArchitecture.reason ||
              'Interactive OAuth popup tokens are stored strictly in browser memory (never in localStorage) and expire after ~60 minutes. Unattended background synchronization when your browser is closed is NOT active in this preview environment because it requires a custom production domain, server-side OAuth authorization-code callback with client secret, encrypted refresh-token storage, and a background worker.'}
          </p>
          <p>
            <strong className="text-slate-900">Google OAuth Restricted Scope Verification:</strong>{' '}
            Because <code className="font-mono-num bg-slate-100 px-1 py-0.5 rounded">gmail.readonly</code> and <code className="font-mono-num bg-slate-100 px-1 py-0.5 rounded">gmail.send</code> are Google Restricted Scopes, unverified apps are limited to explicitly listed Test Users (up to 100 users) in Google Cloud Console. Public multi-organization rollout requires Google Trust &amp; Safety OAuth App Verification, a published privacy policy, a scope justification video, and an annual CASA Tier 2 security assessment.
          </p>
        </div>
      </div>
    </div>
  );
};
