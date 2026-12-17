import React, { useState } from 'react';
import {
  Save,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Mail,
} from 'lucide-react';
import {
  CIVIC_DEPARTMENTS,
  CivicDepartment,
  GmailConnectionDoc,
  NavView,
  OfficerSettingsDoc,
  SupportedAIModel,
  SupportedEmbeddingModel,
  SystemHealthInfo,
  UserProfile,
} from '../types';
import { logoutOfficer } from '../firebase';
import {
  updateOfficerProfile,
  updateOfficerSettingsDoc,
} from '../services/firestoreService';

interface SettingsViewProps {
  uid: string;
  profile: UserProfile | null;
  settings: OfficerSettingsDoc | null;
  gmailConnection: GmailConnectionDoc | null;
  systemHealth: SystemHealthInfo | null;
  onNavigate: (view: NavView) => void;
  onDataChanged: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  profile,
  settings,
  gmailConnection,
  systemHealth,
  onNavigate,
  onDataChanged,
}) => {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [departmentFocus, setDepartmentFocus] = useState(
    profile?.departmentFocus || 'All Departments'
  );
  const [aiModel, setAiModel] = useState<SupportedAIModel>(
    settings?.aiModel || 'gemini-3.5-flash-lite'
  );
  const [embeddingModel, setEmbeddingModel] = useState<SupportedEmbeddingModel>(
    settings?.embeddingModel || 'gemini-embedding-2'
  );
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(
    settings?.similarityThreshold ?? 0.78
  );
  const [deptEmails, setDeptEmails] = useState<Partial<Record<CivicDepartment, string>>>(
    settings?.departmentEmails || {}
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSavedNotice(null);

    try {
      await updateOfficerProfile(uid, {
        displayName: displayName.trim() || profile?.email || 'Officer',
        email: profile?.email || '',
        departmentFocus,
      });

      const cleanDeptEmails: Partial<Record<CivicDepartment, string>> = {};
      for (const d of CIVIC_DEPARTMENTS) {
        cleanDeptEmails[d] = (deptEmails[d] || '').trim().slice(0, 254);
      }

      await updateOfficerSettingsDoc(uid, {
        aiModel,
        embeddingModel,
        similarityThreshold: Number(similarityThreshold),
        departmentEmails: cleanDeptEmails,
      });

      await onDataChanged();
      setSavedNotice('Settings and department routing addresses saved to Firestore.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Workspace &amp; System Settings
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure your officer profile, verified AI models, similarity threshold, and real department routing addresses.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void logoutOfficer()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{savedNotice}</span>
        </div>
      )}

      <form onSubmit={handleSaveAll} className="space-y-6">
        {/* Officer Profile + Gmail Link */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Officer Profile</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CivicPulse Login Email
              </label>
              <input
                type="text"
                disabled
                value={profile?.email || ''}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Department Focus
              </label>
              <select
                value={departmentFocus}
                onChange={(e) => setDepartmentFocus(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="All Departments">All Departments</option>
                {CIVIC_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-600">
              Connected Gmail Mailbox:{' '}
              <strong className="text-slate-900">
                {gmailConnection?.gmailEmail || 'Not connected'}
              </strong>{' '}
              ({gmailConnection?.status || 'disconnected'})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('gmail')}
              className="inline-flex items-center gap-1.5 text-slate-900 font-medium hover:underline"
            >
              <Mail className="w-3.5 h-3.5" />
              Manage Gmail Connection
            </button>
          </div>
        </div>

        {/* AI Provider & Model Configuration */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              AI Inference &amp; Embedding Configuration
            </h2>
            <span className="text-xs text-slate-500">
              Server key status:{' '}
              <strong className={systemHealth?.geminiKeyConfigured ? 'text-emerald-700' : 'text-red-700'}>
                {systemHealth?.geminiKeyConfigured ? 'GEMINI_API_KEY configured' : 'Missing GEMINI_API_KEY'}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Triage &amp; Summarization Model
              </label>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value as SupportedAIModel)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="gemini-3.5-flash-lite">
                  gemini-3.5-flash-lite (Verified Fast · Recommended)
                </option>
                <option value="gemini-4-hydrogen">
                  gemini-4-hydrogen (Auto-fallback to 3.5-flash-lite on 503)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Embedding Model
              </label>
              <select
                value={embeddingModel}
                onChange={(e) => setEmbeddingModel(e.target.value as SupportedEmbeddingModel)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="gemini-embedding-2">
                  gemini-embedding-2 (Verified · 3072 dims)
                </option>
                <option value="gemini-embedding-001">
                  gemini-embedding-001 (Verified · 3072 dims)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Semantic Match Threshold ({(similarityThreshold * 100).toFixed(0)}%)
              </label>
              <input
                type="range"
                min={0.55}
                max={0.95}
                step={0.01}
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
          </div>
        </div>

        {/* Configurable Department Destinations */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Department Routing Destinations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter verified recipient email addresses for your municipality or test accounts. CivicPulse never invents government addresses.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CIVIC_DEPARTMENTS.map((dept) => (
              <div key={dept}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {dept}
                </label>
                <input
                  type="email"
                  value={deptEmails[dept] || ''}
                  onChange={(e) =>
                    setDeptEmails((prev) => ({ ...prev, [dept]: e.target.value }))
                  }
                  placeholder={`Enter real destination email for ${dept}`}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {busy ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Honest Implementation & Hosting Status Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600">
        <h2 className="text-sm font-semibold text-slate-900">
          Implementation &amp; Billing Status Transparency
        </h2>
        <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
          <li>
            <strong className="text-slate-900">Implemented &amp; Active (No-Cost Firebase Spark):</strong>{' '}
            Multi-user Firebase Auth, strict per-UID Firestore security rules, Express ID-token verification, Gemini AI triage (<code className="font-mono-num">gemini-3.5-flash-lite</code> / <code className="font-mono-num">gemini-4-hydrogen</code>), 3072-dim embeddings (<code className="font-mono-num">gemini-embedding-2</code>), Collective Grievance Intelligence clustering, explainable priority, and 232-record synthetic evaluation.
          </li>
          <li>
            <strong className="text-slate-900">Implemented, Dependent on OAuth Confirmation / Test Users:</strong>{' '}
            Separate Gmail connection (<code className="font-mono-num">gmail.readonly</code> + <code className="font-mono-num">gmail.send</code>), manual &amp; active-session sync, and verified department forwarding.
          </li>
          <li>
            <strong className="text-slate-900">Not Implemented in Preview (Requires Custom Domain &amp; GCP Billing):</strong>{' '}
            Unattended background sync with stored refresh tokens while browser is closed, and standalone Cloud Run production hosting outside AI Studio (Cloud Run requires a GCP billing account with a 2M-request/month free tier; Firebase Spark covers Auth, Firestore, and static Hosting only).
          </li>
        </ul>
      </div>
    </div>
  );
};
