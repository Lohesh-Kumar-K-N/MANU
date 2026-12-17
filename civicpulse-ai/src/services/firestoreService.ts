import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  CIVIC_DEPARTMENTS,
  CivicDepartment,
  ComplaintDoc,
  EvaluationRunDoc,
  GmailConnectionDoc,
  IncidentDoc,
  OfficerSettingsDoc,
  RoutingLogDoc,
  UserProfile,
} from '../types';

function makeSafeId(prefix: string, raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 90);
  return `${prefix}_${cleaned}`;
}

export async function ensureOfficerDocuments(params: {
  uid: string;
  email: string;
  displayName: string;
  departmentFocus?: string;
}): Promise<{
  profile: UserProfile;
  gmailConnection: GmailConnectionDoc;
  settings: OfficerSettingsDoc;
}> {
  const userRef = doc(db, 'users', params.uid);
  const gmailRef = doc(db, 'gmailConnections', params.uid);
  const settingsRef = doc(db, 'settings', params.uid);

  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      profile = {
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || params.email.split('@')[0],
        role: 'officer',
        departmentFocus: params.departmentFocus || 'All Departments',
      };
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }

  let gmailConnection: GmailConnectionDoc;
  try {
    const snap = await getDoc(gmailRef);
    if (!snap.exists()) {
      gmailConnection = {
        ownerId: params.uid,
        gmailEmail: '',
        status: 'disconnected',
        scopes: [],
        lastSyncAt: '',
        importedCount: 0,
        lastError: '',
        syncQuery: 'in:inbox',
      };
      await setDoc(gmailRef, {
        ...gmailConnection,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      gmailConnection = snap.data() as GmailConnectionDoc;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gmailConnections/${params.uid}`);
  }

  let settings: OfficerSettingsDoc;
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      const emptyEmails: Partial<Record<CivicDepartment, string>> = {};
      for (const d of CIVIC_DEPARTMENTS) emptyEmails[d] = '';
      settings = {
        ownerId: params.uid,
        aiModel: 'gemini-3.5-flash-lite',
        embeddingModel: 'gemini-embedding-2',
        similarityThreshold: 0.78,
        autoGroupProposed: true,
        departmentEmails: emptyEmails,
      };
      await setDoc(settingsRef, {
        ...settings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      settings = snap.data() as OfficerSettingsDoc;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `settings/${params.uid}`);
  }

  return { profile, gmailConnection, settings };
}

export async function updateOfficerProfile(
  uid: string,
  updates: { displayName: string; email: string; departmentFocus: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, 120),
      email: updates.email.slice(0, 254),
      departmentFocus: updates.departmentFocus.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateGmailConnectionDoc(
  uid: string,
  updates: Partial<
    Pick<
      GmailConnectionDoc,
      'gmailEmail' | 'status' | 'scopes' | 'lastSyncAt' | 'importedCount' | 'lastError' | 'syncQuery'
    >
  >
): Promise<void> {
  const path = `gmailConnections/${uid}`;
  try {
    await updateDoc(doc(db, 'gmailConnections', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOfficerSettingsDoc(
  uid: string,
  updates: Partial<
    Pick<
      OfficerSettingsDoc,
      'aiModel' | 'embeddingModel' | 'similarityThreshold' | 'autoGroupProposed' | 'departmentEmails'
    >
  >
): Promise<void> {
  const path = `settings/${uid}`;
  try {
    await updateDoc(doc(db, 'settings', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listOfficerComplaints(uid: string): Promise<ComplaintDoc[]> {
  const path = 'complaints';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('receivedAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintDoc, 'id'>) }));
  } catch (err) {
    // Fallback without orderBy if composite index isn't built yet
    try {
      const qFallback = query(collection(db, path), where('ownerId', '==', uid), limit(150));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ComplaintDoc, 'id'>) }))
        .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function saveSyncedComplaints(
  uid: string,
  messages: Array<{
    gmailMessageId: string;
    threadId: string;
    sender: string;
    subject: string;
    bodyText: string;
    receivedAt: string;
  }>
): Promise<number> {
  if (!messages.length) return 0;
  const path = 'complaints';
  let inserted = 0;
  try {
    const batch = writeBatch(db);
    for (const m of messages) {
      const docId = makeSafeId(uid.slice(0, 14), m.gmailMessageId);
      const ref = doc(db, path, docId);
      const payload: Omit<ComplaintDoc, 'id'> = {
        ownerId: uid,
        gmailMessageId: m.gmailMessageId.slice(0, 160),
        threadId: (m.threadId || '').slice(0, 160),
        sender: m.sender.slice(0, 254),
        subject: m.subject.slice(0, 300),
        bodyText: m.bodyText.slice(0, 20000),
        receivedAt: m.receivedAt.slice(0, 64),
        isGrievance: true,
        relevanceReason: '',
        summary: '',
        department: 'Pending',
        urgency: 'Unknown',
        urgencyReason: '',
        classificationReason: '',
        location: 'Unknown',
        supportingDetails: [],
        confidence: 0,
        embeddingDimensions: 0,
        embeddingVector: [],
        processingStatus: 'synced',
        reviewStatus: 'unreviewed',
        incidentId: '',
        aiProvider: '',
        aiModelUsed: '',
        errorMessage: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
      inserted += 1;
    }
    await batch.commit();
    return inserted;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveComplaintAnalysisResult(
  complaintId: string,
  payload: {
    isGrievance: boolean;
    relevanceReason: string;
    summary: string;
    department: ComplaintDoc['department'];
    urgency: ComplaintDoc['urgency'];
    urgencyReason: string;
    classificationReason: string;
    location: string;
    supportingDetails: string[];
    confidence: number;
    embeddingDimensions: number;
    embeddingVector: number[];
    processingStatus: ComplaintDoc['processingStatus'];
    aiProvider: string;
    aiModelUsed: string;
    errorMessage: string;
  }
): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateComplaintReview(
  complaintId: string,
  updates: {
    reviewStatus: ComplaintDoc['reviewStatus'];
    department: ComplaintDoc['department'];
    urgency: ComplaintDoc['urgency'];
  }
): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function linkComplaintToIncident(
  complaintId: string,
  incidentId: string
): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    await updateDoc(doc(db, 'complaints', complaintId), {
      incidentId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listOfficerIncidents(uid: string): Promise<IncidentDoc[]> {
  const path = 'incidents';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IncidentDoc, 'id'>) }))
      .sort((a, b) => b.priorityScore - a.priorityScore);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProposedIncident(
  uid: string,
  proposal: Omit<
    IncidentDoc,
    'id' | 'ownerId' | 'reviewStatus' | 'approvedDepartment' | 'approvedPriority' | 'reviewedBy' | 'reviewedAt' | 'createdAt' | 'updatedAt'
  >
): Promise<string> {
  const path = 'incidents';
  const id = makeSafeId(`inc_${uid.slice(0, 8)}`, `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, path, id), {
      ownerId: uid,
      ...proposal,
      reviewStatus: 'proposed',
      approvedDepartment: '',
      approvedPriority: '',
      reviewedBy: '',
      reviewedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const cid of proposal.complaintIds) {
      await linkComplaintToIncident(cid, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateIncidentDecision(
  incidentId: string,
  updates: {
    reviewStatus: IncidentDoc['reviewStatus'];
    approvedDepartment: string;
    approvedPriority: string;
    reviewedBy: string;
    reviewedAt: string;
  }
): Promise<void> {
  const path = `incidents/${incidentId}`;
  try {
    await updateDoc(doc(db, 'incidents', incidentId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function separateComplaintFromIncident(params: {
  incident: IncidentDoc;
  complaintIdToRemove: string;
}): Promise<void> {
  const remaining = params.incident.complaintIds.filter((id) => id !== params.complaintIdToRemove);
  await linkComplaintToIncident(params.complaintIdToRemove, '');

  const path = `incidents/${params.incident.id}`;
  try {
    if (remaining.length < 2) {
      // Unlink any remaining item and delete or dismiss the incident
      for (const remId of remaining) {
        await linkComplaintToIncident(remId, '');
      }
      await deleteDoc(doc(db, 'incidents', params.incident.id));
    } else {
      await updateDoc(doc(db, 'incidents', params.incident.id), {
        complaintIds: remaining,
        reportCount: remaining.length,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function dismissIncidentAndUnlink(incident: IncidentDoc, officerEmail: string): Promise<void> {
  for (const cid of incident.complaintIds) {
    await linkComplaintToIncident(cid, '');
  }
  await updateIncidentDecision(incident.id, {
    reviewStatus: 'dismissed',
    approvedDepartment: incident.approvedDepartment,
    approvedPriority: incident.approvedPriority,
    reviewedBy: officerEmail,
    reviewedAt: new Date().toISOString(),
  });
}

export async function createRoutingLog(
  uid: string,
  log: Omit<RoutingLogDoc, 'id' | 'ownerId' | 'createdAt'>
): Promise<string> {
  const path = 'routingLogs';
  const id = makeSafeId(`log_${uid.slice(0, 8)}`, `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  try {
    await setDoc(doc(db, path, id), {
      ownerId: uid,
      ...log,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function listRoutingLogs(uid: string): Promise<RoutingLogDoc[]> {
  const path = 'routingLogs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RoutingLogDoc, 'id'>) }))
      .reverse();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveEvaluationRun(
  uid: string,
  run: Omit<EvaluationRunDoc, 'id' | 'ownerId' | 'createdAt'>
): Promise<string> {
  const path = 'evaluationRuns';
  const id = makeSafeId(`eval_${uid.slice(0, 8)}`, `${Date.now()}`);
  try {
    await setDoc(doc(db, path, id), {
      ownerId: uid,
      ...run,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function listEvaluationRuns(uid: string): Promise<EvaluationRunDoc[]> {
  const path = 'evaluationRuns';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<EvaluationRunDoc, 'id'>) }))
      .reverse();
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
