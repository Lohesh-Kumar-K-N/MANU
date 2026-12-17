import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  LayoutDashboard,
  Mail,
  Inbox,
  Layers,
  Send,
  FlaskConical,
  Settings,
  Building2,
  Menu,
  X,
} from 'lucide-react';
import {
  auth,
  getInMemoryGmailEmail,
  getInMemoryGmailToken,
  testFirestoreConnection,
} from './firebase';
import {
  ensureOfficerDocuments,
  listEvaluationRuns,
  listOfficerComplaints,
  listOfficerIncidents,
  listRoutingLogs,
  saveSyncedComplaints,
  updateGmailConnectionDoc,
} from './services/firestoreService';
import { fetchSystemHealth, syncGmailInboxApi } from './services/apiClient';
import {
  ComplaintDoc,
  EvaluationRunDoc,
  GmailConnectionDoc,
  IncidentDoc,
  NavView,
  OfficerSettingsDoc,
  RoutingLogDoc,
  SystemHealthInfo,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { GmailIntegrationView } from './components/GmailIntegrationView';
import { ComplaintInboxView } from './components/ComplaintInboxView';
import { IncidentIntelligenceView } from './components/IncidentIntelligenceView';
import { ReviewRoutingView } from './components/ReviewRoutingView';
import { EvaluationLabView } from './components/EvaluationLabView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'gmail', label: 'Gmail Sync', icon: Mail },
  { id: 'inbox', label: 'Complaint Inbox', icon: Inbox },
  { id: 'incidents', label: 'Incident Intelligence', icon: Layers },
  { id: 'routing', label: 'Review & Routing', icon: Send },
  { id: 'evaluation', label: 'Evaluation Lab', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function WorkspaceShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [nav, setNav] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [gmailConnection, setGmailConnection] = useState<GmailConnectionDoc | null>(null);
  const [settings, setSettings] = useState<OfficerSettingsDoc | null>(null);
  const [complaints, setComplaints] = useState<ComplaintDoc[]>([]);
  const [incidents, setIncidents] = useState<IncidentDoc[]>([]);
  const [routingLogs, setRoutingLogs] = useState<RoutingLogDoc[]>([]);
  const [evaluationRuns, setEvaluationRuns] = useState<EvaluationRunDoc[]>([]);
  const [systemHealth, setSystemHealth] = useState<SystemHealthInfo | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [autoSyncActive, setAutoSyncActive] = useState(false);

  useEffect(() => {
    void testFirestoreConnection();
    void fetchSystemHealth()
      .then((h) => setSystemHealth(h))
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async (user: User) => {
    if (!user.emailVerified) return;
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const base = await ensureOfficerDocuments({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
      });
      setProfile(base.profile);
      setGmailConnection(base.gmailConnection);
      setSettings(base.settings);

      const [cList, iList, rLogs, eRuns] = await Promise.all([
        listOfficerComplaints(user.uid),
        listOfficerIncidents(user.uid),
        listRoutingLogs(user.uid),
        listEvaluationRuns(user.uid),
      ]);

      setComplaints(cList);
      setIncidents(iList);
      setRoutingLogs(rLogs);
      setEvaluationRuns(eRuns);
    } catch (err: unknown) {
      setWorkspaceError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && firebaseUser && firebaseUser.emailVerified) {
      void loadWorkspaceData(firebaseUser);
    } else if (authReady && !firebaseUser) {
      setProfile(null);
      setGmailConnection(null);
      setSettings(null);
      setComplaints([]);
      setIncidents([]);
      setRoutingLogs([]);
      setEvaluationRuns([]);
      setAutoSyncActive(false);
    }
  }, [authReady, firebaseUser, loadWorkspaceData]);

  // Active-session periodic Gmail sync (runs only while signed in with an in-memory Gmail token)
  useEffect(() => {
    if (!autoSyncActive || !firebaseUser?.emailVerified) return;
    const timer = window.setInterval(async () => {
      if (!getInMemoryGmailToken()) return;
      try {
        const res = await syncGmailInboxApi({
          query: gmailConnection?.syncQuery || 'in:inbox',
          maxResults: 10,
          existingIds: complaints.map((c) => c.gmailMessageId),
        });
        const saved = await saveSyncedComplaints(firebaseUser.uid, res.newMessages);
        await updateGmailConnectionDoc(firebaseUser.uid, {
          gmailEmail: res.profile.emailAddress,
          status: 'connected',
          lastSyncAt: new Date().toISOString(),
          importedCount: (gmailConnection?.importedCount || 0) + saved,
          lastError: '',
        });
        if (saved > 0) {
          await loadWorkspaceData(firebaseUser);
        }
      } catch (err: unknown) {
        await updateGmailConnectionDoc(firebaseUser.uid, {
          status: 'error',
          lastError: err instanceof Error ? err.message.slice(0, 480) : 'Periodic sync error',
        }).catch(() => {});
      }
    }, 5 * 60 * 1000);

    return () => window.clearInterval(timer);
  }, [autoSyncActive, firebaseUser, gmailConnection, complaints, loadWorkspaceData]);

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setFirebaseUser(auth.currentUser ? { ...auth.currentUser } as User : null);
    if (auth.currentUser.emailVerified) {
      await loadWorkspaceData(auth.currentUser);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">Verifying officer session...</p>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={firebaseUser && !firebaseUser.emailVerified ? firebaseUser : null}
        onRefreshVerification={handleRefreshVerification}
      />
    );
  }

  const connectedMailbox = getInMemoryGmailEmail() || gmailConnection?.gmailEmail;
  const activeNavTitle = NAV_ITEMS.find((item) => item.id === nav)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            CivicPulse AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNav(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs space-y-1">
          <p className="font-medium text-slate-900 truncate">
            {profile?.displayName || firebaseUser.email}
          </p>
          <p className="text-slate-500 truncate">Login: {firebaseUser.email}</p>
          <p className="text-slate-500 truncate">
            Gmail: {connectedMailbox || 'Not linked'}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex">
          <div className="w-64 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-sm font-bold text-slate-900 font-display">
                CivicPulse AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-slate-500 truncate">
              Workspace / <strong className="text-slate-900 font-medium">{activeNavTitle}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[240px]">
              {firebaseUser.email}
            </span>
            <button
              type="button"
              onClick={() => setNav('gmail')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {connectedMailbox ? `Gmail: ${connectedMailbox}` : 'Connect Gmail'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {workspaceError && (
            <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {workspaceError}
            </div>
          )}

          {loadingWorkspace && complaints.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Loading isolated officer workspace from Firestore...
            </div>
          ) : (
            <>
              {nav === 'dashboard' && (
                <DashboardView
                  complaints={complaints}
                  incidents={incidents}
                  routingLogs={routingLogs}
                  gmailConnection={gmailConnection}
                  onNavigate={setNav}
                />
              )}

              {nav === 'gmail' && (
                <GmailIntegrationView
                  uid={firebaseUser.uid}
                  loginEmail={firebaseUser.email || ''}
                  gmailConnection={gmailConnection}
                  existingComplaints={complaints}
                  systemHealth={systemHealth}
                  autoSyncActive={autoSyncActive}
                  onToggleAutoSync={setAutoSyncActive}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}

              {nav === 'inbox' && (
                <ComplaintInboxView
                  complaints={complaints}
                  settings={settings}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}

              {nav === 'incidents' && (
                <IncidentIntelligenceView
                  uid={firebaseUser.uid}
                  officerEmail={firebaseUser.email || ''}
                  complaints={complaints}
                  incidents={incidents}
                  settings={settings}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}

              {nav === 'routing' && (
                <ReviewRoutingView
                  uid={firebaseUser.uid}
                  officerEmail={firebaseUser.email || ''}
                  complaints={complaints}
                  incidents={incidents}
                  routingLogs={routingLogs}
                  settings={settings}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}

              {nav === 'evaluation' && (
                <EvaluationLabView
                  uid={firebaseUser.uid}
                  settings={settings}
                  evaluationRuns={evaluationRuns}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}

              {nav === 'settings' && (
                <SettingsView
                  uid={firebaseUser.uid}
                  profile={profile}
                  settings={settings}
                  gmailConnection={gmailConnection}
                  systemHealth={systemHealth}
                  onNavigate={setNav}
                  onDataChanged={() => loadWorkspaceData(firebaseUser)}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}
