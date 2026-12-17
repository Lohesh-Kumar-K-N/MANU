import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import {
  AuthenticatedRequest,
  requireFirebaseAuth,
  requireGmailToken,
} from './server/authMiddleware.ts';
import {
  getGmailProfile,
  GmailApiError,
  sendGmailMessage,
  syncGmailMessages,
} from './server/gmail/client.ts';
import { createConfiguredAIProvider } from './server/ai/provider.ts';
import { buildProposedClusters, ClusterableComplaint } from './server/ai/clustering.ts';
import { generateSyntheticDataset, getSyntheticDatasetStats } from './server/evaluation/dataset.ts';
import { runRealSyntheticEvaluation } from './server/evaluation/evaluator.ts';
import { SupportedAIModel, SupportedEmbeddingModel } from './server/types.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '4mb' }));

  // Public health & capability introspection (no secrets exposed)
  app.get('/api/health', (_req, res) => {
    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      status: 'ok',
      aiProvider: 'Google Gemini API (@google/genai)',
      geminiKeyConfigured: hasGeminiKey,
      verifiedModels: {
        classification: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        embeddings: [
          { id: 'gemini-embedding-2', dimensions: 3072 },
          { id: 'gemini-embedding-001', dimensions: 3072 },
        ],
      },
      oauthArchitecture: {
        interactiveSessionSync: true,
        unattendedBackgroundRefreshSync: false,
        reason:
          'Interactive OAuth popup tokens (separate from Firebase Auth login) are held in browser memory and forwarded via X-Gmail-Access-Token. Unattended background sync while closed requires a custom domain with server-side OAuth redirect URIs and encrypted refresh-token storage.',
      },
    });
  });

  // Gmail API endpoints — require BOTH verified Firebase Auth AND separate Gmail OAuth token
  app.get(
    '/api/gmail/profile',
    requireFirebaseAuth,
    requireGmailToken,
    async (req: AuthenticatedRequest, res) => {
      try {
        const profile = await getGmailProfile(req.gmailAccessToken!);
        res.json({
          firebaseUid: req.firebaseUser!.uid,
          firebaseEmail: req.firebaseUser!.email || '',
          gmailEmail: profile.emailAddress,
          messagesTotal: profile.messagesTotal,
          threadsTotal: profile.threadsTotal,
        });
      } catch (err: unknown) {
        if (err instanceof GmailApiError) {
          res.status(err.status).json({ error: err.message, code: 'GMAIL_API_ERROR' });
          return;
        }
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load Gmail profile.' });
      }
    }
  );

  app.post(
    '/api/gmail/sync',
    requireFirebaseAuth,
    requireGmailToken,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { query, maxResults, existingIds } = req.body as {
          query?: string;
          maxResults?: number;
          existingIds?: string[];
        };
        const existingSet = new Set(Array.isArray(existingIds) ? existingIds.map(String) : []);
        const result = await syncGmailMessages({
          accessToken: req.gmailAccessToken!,
          query,
          maxResults,
          existingIds: existingSet,
        });
        res.json(result);
      } catch (err: unknown) {
        if (err instanceof GmailApiError) {
          res.status(err.status).json({ error: err.message, code: 'GMAIL_API_ERROR' });
          return;
        }
        res.status(500).json({ error: err instanceof Error ? err.message : 'Gmail synchronization failed.' });
      }
    }
  );

  app.post(
    '/api/gmail/send',
    requireFirebaseAuth,
    requireGmailToken,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { to, subject, bodyText, approvedByOfficer } = req.body as {
          to?: string;
          subject?: string;
          bodyText?: string;
          approvedByOfficer?: boolean;
        };
        if (approvedByOfficer !== true) {
          res.status(400).json({
            error: 'Explicit officer approval is required before forwarding any grievance email.',
          });
          return;
        }
        if (!to || !subject || !bodyText) {
          res.status(400).json({ error: 'Recipient email, subject, and message body are required.' });
          return;
        }
        const sent = await sendGmailMessage({
          accessToken: req.gmailAccessToken!,
          to,
          subject,
          bodyText,
        });
        res.json({
          delivered: true,
          messageId: sent.id,
          threadId: sent.threadId,
          sentAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        if (err instanceof GmailApiError) {
          res.status(err.status).json({ error: err.message, code: 'GMAIL_SEND_FAILED' });
          return;
        }
        res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send email.' });
      }
    }
  );

  // Server-side Gemini AI Analysis + Embeddings (API key stays strictly server-side)
  app.post('/api/ai/analyze', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { complaints, aiModel, embeddingModel } = req.body as {
        complaints?: Array<{
          id: string;
          subject: string;
          sender: string;
          bodyText: string;
          receivedAt: string;
        }>;
        aiModel?: SupportedAIModel;
        embeddingModel?: SupportedEmbeddingModel;
      };

      if (!Array.isArray(complaints) || complaints.length === 0) {
        res.status(400).json({ error: 'At least one complaint item is required for analysis.' });
        return;
      }

      const provider = createConfiguredAIProvider();
      const chosenModel: SupportedAIModel =
        aiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';
      const chosenEmbedModel: SupportedEmbeddingModel =
        embeddingModel === 'gemini-embedding-001' ? 'gemini-embedding-001' : 'gemini-embedding-2';

      const results = [];
      for (const item of complaints.slice(0, 15)) {
        try {
          const analysis = await provider.analyzeComplaint(item, chosenModel);
          let embeddingVector: number[] = [];
          let embeddingDimensions = 0;

          if (analysis.isGrievance) {
            const embedInput = `${item.subject}\n${analysis.summary}\nLocation: ${analysis.location}\nDepartment: ${analysis.department}`;
            const emb = await provider.embedText(embedInput, chosenEmbedModel);
            embeddingVector = emb.vector;
            embeddingDimensions = emb.vector.length;
          }

          results.push({
            id: item.id,
            status: analysis.isGrievance ? ('analyzed' as const) : ('irrelevant' as const),
            analysis,
            embeddingVector,
            embeddingDimensions,
            errorMessage: '',
          });
        } catch (itemErr: unknown) {
          results.push({
            id: item.id,
            status: 'error' as const,
            errorMessage: itemErr instanceof Error ? itemErr.message : String(itemErr),
          });
        }
      }

      res.json({ results });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI analysis failed.' });
    }
  });

  // Collective Grievance Intelligence Clustering
  app.post('/api/ai/cluster', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { complaints, similarityThreshold, aiModel } = req.body as {
        complaints?: ClusterableComplaint[];
        similarityThreshold?: number;
        aiModel?: SupportedAIModel;
      };

      if (!Array.isArray(complaints) || complaints.length < 2) {
        res.json({ proposals: [] });
        return;
      }

      const threshold =
        typeof similarityThreshold === 'number'
          ? Math.max(0.5, Math.min(0.98, similarityThreshold))
          : 0.78;
      const chosenModel: SupportedAIModel =
        aiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite';

      const provider = createConfiguredAIProvider();
      const proposals = await buildProposedClusters({
        complaints,
        threshold,
        provider,
        aiModel: chosenModel,
      });

      res.json({ proposals });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Clustering failed.' });
    }
  });

  // Synthetic Dataset Inspection & Real Evaluation
  app.get('/api/evaluation/dataset', requireFirebaseAuth, (_req, res) => {
    const records = generateSyntheticDataset();
    const stats = getSyntheticDatasetStats(records);
    res.json({
      stats,
      records,
    });
  });

  app.post('/api/evaluation/run', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { aiModel, embeddingModel, similarityThreshold, sampleSize } = req.body as {
        aiModel?: SupportedAIModel;
        embeddingModel?: SupportedEmbeddingModel;
        similarityThreshold?: number;
        sampleSize?: number;
      };

      const provider = createConfiguredAIProvider();
      const result = await runRealSyntheticEvaluation({
        provider,
        aiModel: aiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite',
        embeddingModel:
          embeddingModel === 'gemini-embedding-001' ? 'gemini-embedding-001' : 'gemini-embedding-2',
        similarityThreshold:
          typeof similarityThreshold === 'number'
            ? Math.max(0.5, Math.min(0.98, similarityThreshold))
            : 0.78,
        sampleSize: typeof sampleSize === 'number' ? sampleSize : 18,
      });

      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Evaluation run failed.' });
    }
  });

  // Mount Vite middleware in dev or serve built SPA in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicPulse AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
