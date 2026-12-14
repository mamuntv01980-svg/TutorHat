import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) : 0;
const envPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const PORT =
  (cliPort > 0 ? cliPort : 0) ||
  (process.env.NODE_ENV !== 'production' && envPort && nginxPort && envPort === nginxPort
    ? Number(process.env.DEFAULT_APP_PORT) || 3000
    : envPort) ||
  3000;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface ServerDb {
  requests: any[];
  jobs: any[];
  applications: any[];
  tutors: any[];
  users: any[];
  demos: any[];
  confirmations: any[];
  attendance: any[];
  payments: any[];
  certificates: any[];
  reviews: any[];
  settings: any;
  adminSecurity: {
    primaryAdminPhone: string;
    primaryAdminEmail: string;
    adminPasswordHash: string;
    adminPinHash: string;
    adminPinSalt: string;
    twoFactorEnabled: boolean;
  };
  lastUpdated: string;
}

const DEFAULT_SALT = 'tutorhat_sec_salt_';
const ADMIN_AUTH_FAILURES = new Map<string, { count: number; lockUntil: number }>();
const ACTIVE_ADMIN_TOKENS = new Map<string, { adminId: string; expiresAt: number }>();

function hashSha256(value: string, salt: string = DEFAULT_SALT): string {
  return crypto.createHash('sha256').update(`${salt}${value}`).digest('hex');
}

function timingSafeHexMatch(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function getInitialDb(): ServerDb {
  return {
    requests: [],
    jobs: [],
    applications: [],
    tutors: [],
    users: [
      {
        id: 'user_admin_01',
        name: 'Super Admin Mamun',
        email: 'mamuntv01980@gmail.com',
        phone: '01752617360',
        role: 'admin',
        gender: 'male',
        status: 'active',
        createdAt: new Date().toISOString()
      }
    ],
    demos: [],
    confirmations: [],
    attendance: [],
    payments: [],
    certificates: [],
    reviews: [],
    settings: {
      siteName: 'TutorHat',
      tagline: 'Smart Tutoring & Education Ecosystem Bangladesh',
      supportPhone: '01752617360',
      supportEmail: 'support@tutorhat.com',
      serviceFeePercentage: 0,
      requireTutorVerificationToPublish: true,
      allowDirectGuardianTutorCall: false,
      defaultCurrency: '৳',
      paymentAccounts: {
        bkashNumber: '01610582917',
        nagadNumber: '01610582917'
      },
      socialLinks: {
        facebook: 'https://facebook.com/tutorhatbd',
        whatsapp: 'https://wa.me/8801752617360'
      }
    },
    adminSecurity: {
      primaryAdminPhone: '01752617360',
      primaryAdminEmail: 'mamuntv01980@gmail.com',
      adminPasswordHash: process.env.ADMIN_PASSWORD_HASH || '',
      adminPinHash: process.env.ADMIN_PIN_HASH || '',
      adminPinSalt: DEFAULT_SALT,
      twoFactorEnabled: false
    },
    lastUpdated: new Date().toISOString()
  };
}

function loadDb(): ServerDb {
  const LEGACY_DEFAULT_HASH = '9ba5b4d71a7b4455e4230a991e795c0fd2d91c179ee0671b7add49cf9be962fb';
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      const rawSec = parsed.adminSecurity || {};
      const cleanedPasswordHash =
        rawSec.adminPasswordHash === LEGACY_DEFAULT_HASH ? (process.env.ADMIN_PASSWORD_HASH || '') : rawSec.adminPasswordHash;
      const cleanedPinHash =
        rawSec.adminPinHash === LEGACY_DEFAULT_HASH ? (process.env.ADMIN_PIN_HASH || '') : rawSec.adminPinHash;
      return {
        ...getInitialDb(),
        ...parsed,
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
        applications: Array.isArray(parsed.applications) ? parsed.applications : [],
        tutors: Array.isArray(parsed.tutors) ? parsed.tutors : [],
        adminSecurity: {
          ...getInitialDb().adminSecurity,
          ...rawSec,
          primaryAdminEmail: rawSec.primaryAdminEmail && rawSec.primaryAdminEmail !== 'admin@tutorhat.com'
            ? rawSec.primaryAdminEmail
            : 'mamuntv01980@gmail.com',
          adminPasswordHash: cleanedPasswordHash || '',
          adminPinHash: cleanedPinHash || ''
        }
      };
    }
  } catch (err) {
    console.error('Error reading db.json, returning initial db:', err);
  }
  const init = getInitialDb();
  saveDb(init);
  return init;
}

function saveDb(data: ServerDb): void {
  try {
    data.lastUpdated = new Date().toISOString();
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing to db.json:', err);
  }
}

function sanitizeUser(user: any) {
  if (!user || typeof user !== 'object') return user;
  const { passwordHash, passwordSalt, adminPinHash, adminPinSalt, ...safe } = user;
  return safe;
}

function sanitizePublicTutor(tutor: any) {
  if (!tutor || typeof tutor !== 'object') return tutor;
  const {
    nidNumber,
    nidFrontPhoto,
    nidBackPhoto,
    studentIdCardPhoto,
    certificatePhoto,
    passwordHash,
    passwordSalt,
    ...safe
  } = tutor;
  return safe;
}

function isAdminAuthorized(req: Request): boolean {
  const token = req.headers['x-admin-token'];
  if (typeof token === 'string') {
    const entry = ACTIVE_ADMIN_TOKENS.get(token);
    if (entry && entry.expiresAt > Date.now()) {
      return true;
    }
    ACTIVE_ADMIN_TOKENS.delete(token);
  }
  return false;
}

function requireAdminMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!isAdminAuthorized(req)) {
    return res.status(401).json({ success: false, message: 'Admin authentication required.' });
  }
  next();
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '20mb' }));
  app.use(express.urlencoded({ extended: true, limit: '20mb' }));

  const allowedOrigins = new Set(
    [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...(process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(',').map(s => s.trim()) : [])
    ].filter(Boolean)
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Vary', 'Origin');
    }
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Admin-Token');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // ==========================================
  // API ROUTES (Sanitized & Protected)
  // ==========================================

  // 1. Safe Sync (Never exposes adminSecurity hashes or user password hashes)
  app.get('/api/sync', (req: Request, res: Response) => {
    const db = loadDb();
    const isAdmin = isAdminAuthorized(req);

    if (isAdmin) {
      return res.json({
        success: true,
        data: {
          ...db,
          users: (db.users || []).map(sanitizeUser),
          adminSecurity: {
            primaryAdminPhone: db.adminSecurity?.primaryAdminPhone,
            primaryAdminEmail: db.adminSecurity?.primaryAdminEmail,
            twoFactorEnabled: Boolean(db.adminSecurity?.twoFactorEnabled),
            configured: Boolean(db.adminSecurity?.adminPasswordHash || db.adminSecurity?.adminPinHash)
          }
        }
      });
    }

    return res.json({
      success: true,
      data: {
        jobs: (db.jobs || []).filter((j: any) => j.status === 'published'),
        tutors: (db.tutors || [])
          .filter((t: any) => t.verificationStatus === 'verified')
          .map(sanitizePublicTutor),
        settings: db.settings,
        lastUpdated: db.lastUpdated
      }
    });
  });

  // 2. Wipe non-admin data (Admin only)
  app.post('/api/reset-demo', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.requests = [];
    db.jobs = [];
    db.applications = [];
    db.tutors = [];
    db.demos = [];
    db.confirmations = [];
    db.attendance = [];
    db.payments = [];
    db.certificates = [];
    db.reviews = [];
    db.users = (db.users || []).filter(
      (u: any) =>
        u.role === 'admin' ||
        u.id === 'user_admin_01' ||
        u.email === 'mamuntv01980@gmail.com' ||
        u.email === 'admin@tutorhat.com'
    );
    saveDb(db);
    res.json({ success: true, message: 'All non-admin requests, jobs, applications, tutors, and related records wiped cleanly.' });
  });

  // 3. Guardian Tuition Requests
  app.get('/api/requests', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    res.json({ success: true, requests: db.requests });
  });

  app.post('/api/requests', (req: Request, res: Response) => {
    const db = loadDb();
    const newReq = {
      ...req.body,
      id: req.body.id || `req_${Date.now()}`,
      status: 'pending',
      createdAt: req.body.createdAt || new Date().toISOString()
    };
    const existingIdx = db.requests.findIndex(r => r.id === newReq.id);
    if (existingIdx >= 0 && isAdminAuthorized(req)) {
      db.requests[existingIdx] = { ...db.requests[existingIdx], ...newReq };
    } else if (existingIdx < 0) {
      db.requests = [newReq, ...db.requests];
    }
    saveDb(db);
    res.json({ success: true, request: newReq });
  });

  app.put('/api/requests/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    let updatedReq: any = null;
    db.requests = db.requests.map(r => {
      if (r.id === id) {
        updatedReq = { ...r, ...req.body };
        return updatedReq;
      }
      return r;
    });

    if (req.body.status === 'converted_to_job' && req.body.createdJob) {
      const existingJobIdx = db.jobs.findIndex(j => j.id === req.body.createdJob.id);
      if (existingJobIdx >= 0) {
        db.jobs[existingJobIdx] = { ...db.jobs[existingJobIdx], ...req.body.createdJob };
      } else {
        db.jobs = [req.body.createdJob, ...db.jobs];
      }
    }

    saveDb(db);
    res.json({ success: true, request: updatedReq });
  });

  app.delete('/api/requests/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    const linkedJobIds = (db.jobs || []).filter(j => j.guardianRequestId === id).map(j => j.id);
    db.requests = (db.requests || []).filter(r => r.id !== id);
    if (linkedJobIds.length > 0) {
      db.jobs = (db.jobs || []).filter(j => j.guardianRequestId !== id);
      db.applications = (db.applications || []).filter(a => !linkedJobIds.includes(a.jobId));
      db.demos = (db.demos || []).filter(d => !linkedJobIds.includes(d.jobId));
      db.confirmations = (db.confirmations || []).filter(c => !linkedJobIds.includes(c.jobId));
    }
    saveDb(db);
    res.json({ success: true, message: `Request ${id} deleted` });
  });

  // 4. Tutor Profiles (public sees sanitized verified only; admin sees full)
  app.get('/api/tutors', (req: Request, res: Response) => {
    const db = loadDb();
    if (isAdminAuthorized(req)) {
      return res.json({ success: true, tutors: db.tutors });
    }
    return res.json({
      success: true,
      tutors: (db.tutors || [])
        .filter((t: any) => t.verificationStatus === 'verified')
        .map(sanitizePublicTutor)
    });
  });

  app.post('/api/tutors', (req: Request, res: Response) => {
    const db = loadDb();
    const isAdmin = isAdminAuthorized(req);
    const newTutor = {
      ...req.body,
      id: req.body.id || `tut_${Date.now()}`,
      verificationStatus: isAdmin ? (req.body.verificationStatus || 'draft') : 'pending',
      createdAt: req.body.createdAt || new Date().toISOString()
    };
    const existingIdx = db.tutors.findIndex(t => t.id === newTutor.id);
    if (existingIdx >= 0) {
      if (!isAdmin) {
        delete newTutor.verificationStatus;
        delete newTutor.trustScore;
        delete newTutor.badgeLevel;
      }
      db.tutors[existingIdx] = { ...db.tutors[existingIdx], ...newTutor };
    } else {
      db.tutors = [newTutor, ...db.tutors];
    }
    saveDb(db);
    res.json({ success: true, tutor: sanitizePublicTutor(newTutor) });
  });

  app.put('/api/tutors/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    let updatedTutor: any = null;
    db.tutors = db.tutors.map(t => {
      if (t.id === id) {
        updatedTutor = { ...t, ...req.body };
        return updatedTutor;
      }
      return t;
    });
    saveDb(db);
    res.json({ success: true, tutor: updatedTutor });
  });

  app.delete('/api/tutors/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    const targetTutor = (db.tutors || []).find(t => t.id === id);
    const tutorApps = (db.applications || []).filter(a => a.tutorId === id);

    db.tutors = (db.tutors || []).filter(t => t.id !== id);
    if (targetTutor?.userId) {
      db.users = (db.users || []).filter(u => u.id !== targetTutor.userId);
    }
    db.applications = (db.applications || []).filter(a => a.tutorId !== id);
    db.demos = (db.demos || []).filter(d => d.tutorId !== id);
    db.confirmations = (db.confirmations || []).filter(c => c.tutorId !== id);
    db.attendance = (db.attendance || []).filter(a => a.tutorId !== id);
    db.payments = (db.payments || []).filter(p => p.tutorId !== id);
    db.reviews = (db.reviews || []).filter(r => r.tutorId !== id);
    db.certificates = (db.certificates || []).filter(c => c.tutorId !== id);

    db.jobs = (db.jobs || []).map(j => {
      const removedApps = tutorApps.filter(a => a.jobId === j.id).length;
      const wasAssigned = j.assignedTutorId === id;
      if (removedApps > 0 || wasAssigned) {
        const nextJob = {
          ...j,
          totalApplications: Math.max(0, (j.totalApplications || 0) - removedApps)
        };
        if (wasAssigned) {
          nextJob.status = 'published';
          delete nextJob.assignedTutorId;
          delete nextJob.assignedTutorName;
          delete nextJob.assignedDate;
        }
        return nextJob;
      }
      return j;
    });

    saveDb(db);
    res.json({ success: true, message: `Tutor ${id} deleted` });
  });

  // 5. Tuition Jobs
  app.get('/api/jobs', (req: Request, res: Response) => {
    const db = loadDb();
    if (isAdminAuthorized(req)) {
      return res.json({ success: true, jobs: db.jobs });
    }
    return res.json({
      success: true,
      jobs: (db.jobs || []).filter((j: any) => j.status === 'published')
    });
  });

  app.post('/api/jobs', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const newJob = {
      ...req.body,
      id: req.body.id || `JOB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      totalApplications: 0,
      postedDate: req.body.postedDate || new Date().toISOString().split('T')[0],
      status: req.body.status || 'published'
    };
    db.jobs = [newJob, ...db.jobs];
    saveDb(db);
    res.json({ success: true, job: newJob });
  });

  app.put('/api/jobs/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    let updatedJob: any = null;
    db.jobs = db.jobs.map(j => {
      if (j.id === id) {
        updatedJob = { ...j, ...req.body };
        return updatedJob;
      }
      return j;
    });
    saveDb(db);
    res.json({ success: true, job: updatedJob });
  });

  app.delete('/api/jobs/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    const targetJob = (db.jobs || []).find(j => j.id === id);
    db.jobs = (db.jobs || []).filter(j => j.id !== id);
    db.applications = (db.applications || []).filter(a => a.jobId !== id);
    db.demos = (db.demos || []).filter(d => d.jobId !== id);
    db.confirmations = (db.confirmations || []).filter(c => c.jobId !== id);
    if (targetJob?.guardianRequestId) {
      db.requests = (db.requests || []).map(r =>
        r.id === targetJob.guardianRequestId && r.status === 'converted_to_job'
          ? { ...r, status: 'rejected' }
          : r
      );
    }
    saveDb(db);
    res.json({ success: true, message: `Job ${id} deleted` });
  });

  // 6. Tutor Job Applications
  app.get('/api/applications', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    res.json({ success: true, applications: db.applications });
  });

  app.post('/api/applications', (req: Request, res: Response) => {
    const db = loadDb();
    const newApp = {
      ...req.body,
      id: req.body.id || `app_${Date.now()}`,
      status: 'applied',
      appliedAt: req.body.appliedAt || new Date().toISOString()
    };
    db.applications = [newApp, ...db.applications];
    db.jobs = db.jobs.map(j => {
      if (j.id === newApp.jobId) {
        return { ...j, totalApplications: (j.totalApplications || 0) + 1 };
      }
      return j;
    });
    saveDb(db);
    res.json({ success: true, application: newApp });
  });

  app.put('/api/applications/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    let updatedApp: any = null;
    db.applications = db.applications.map(a => {
      if (a.id === id) {
        updatedApp = { ...a, ...req.body };
        return updatedApp;
      }
      return a;
    });
    saveDb(db);
    res.json({ success: true, application: updatedApp });
  });

  app.delete('/api/applications/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    const targetApp = db.applications.find(a => a.id === id);
    if (targetApp) {
      db.applications = db.applications.filter(a => a.id !== id);
      db.jobs = db.jobs.map(j => {
        if (j.id === targetApp.jobId && j.totalApplications > 0) {
          return { ...j, totalApplications: j.totalApplications - 1 };
        }
        return j;
      });
      saveDb(db);
    }
    res.json({ success: true, message: `Application ${id} deleted` });
  });

  // 7. Users Management (Sanitized, no password hashes ever returned; role elevation blocked)
  app.get('/api/users', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    res.json({ success: true, users: (db.users || []).map(sanitizeUser) });
  });

  app.post('/api/users', (req: Request, res: Response) => {
    const db = loadDb();
    const safeRole = req.body.role === 'tutor' ? 'tutor' : 'guardian';
    if (req.body.role === 'admin' && !isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Forbidden role assignment.' });
    }
    const newUser = {
      ...req.body,
      role: req.body.role === 'admin' ? 'admin' : safeRole,
      id: req.body.id || `user_${Date.now()}`,
      status: req.body.status || 'active',
      createdAt: req.body.createdAt || new Date().toISOString()
    };
    const existingIdx = db.users.findIndex(u => u.id === newUser.id);
    if (existingIdx >= 0) {
      if (db.users[existingIdx].role !== 'admin' && newUser.role === 'admin') {
        newUser.role = db.users[existingIdx].role;
      }
      db.users[existingIdx] = { ...db.users[existingIdx], ...newUser };
    } else {
      db.users.push(newUser);
    }
    saveDb(db);
    res.json({ success: true, user: sanitizeUser(newUser) });
  });

  app.delete('/api/users/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const { id } = req.params;
    const linkedReqIds = (db.requests || []).filter(r => r.guardianId === id).map(r => r.id);
    const linkedJobIds = (db.jobs || [])
      .filter(j => j.guardianId === id || linkedReqIds.includes(j.guardianRequestId))
      .map(j => j.id);
    const linkedTutorIds = (db.tutors || []).filter(t => t.userId === id).map(t => t.id);

    db.users = (db.users || []).filter(u => u.id !== id);
    db.requests = (db.requests || []).filter(r => r.guardianId !== id);
    db.jobs = (db.jobs || []).filter(j => !linkedJobIds.includes(j.id));
    db.tutors = (db.tutors || []).filter(t => t.userId !== id);
    db.applications = (db.applications || []).filter(
      a => !linkedJobIds.includes(a.jobId) && !linkedTutorIds.includes(a.tutorId)
    );
    db.demos = (db.demos || []).filter(
      d => d.guardianId !== id && !linkedJobIds.includes(d.jobId) && !linkedTutorIds.includes(d.tutorId)
    );
    db.confirmations = (db.confirmations || []).filter(
      c => c.guardianId !== id && !linkedJobIds.includes(c.jobId) && !linkedTutorIds.includes(c.tutorId)
    );
    db.attendance = (db.attendance || []).filter(
      a => a.guardianId !== id && !linkedTutorIds.includes(a.tutorId)
    );
    db.payments = (db.payments || []).filter(
      p => p.guardianId !== id && !linkedTutorIds.includes(p.tutorId)
    );
    db.reviews = (db.reviews || []).filter(
      r => r.guardianId !== id && !linkedTutorIds.includes(r.tutorId)
    );
    db.certificates = (db.certificates || []).filter(c => !linkedTutorIds.includes(c.tutorId));

    saveDb(db);
    res.json({ success: true, message: `User ${id} deleted` });
  });

  app.delete('/api/demos/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.demos = (db.demos || []).filter(d => d.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.delete('/api/confirmations/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.confirmations = (db.confirmations || []).filter(c => c.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.delete('/api/payments/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.payments = (db.payments || []).filter(p => p.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.delete('/api/certificates/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.certificates = (db.certificates || []).filter(c => c.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  app.delete('/api/reviews/:id', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    db.reviews = (db.reviews || []).filter(r => r.id !== req.params.id);
    saveDb(db);
    res.json({ success: true });
  });

  // 8. Hardened Admin Verification (Salted SHA-256 + Timing-Safe Comparison + Rate Limiting; zero backdoors)
  app.post('/api/admin/verify', (req: Request, res: Response) => {
    const ip = req.ip || 'local';
    const rate = ADMIN_AUTH_FAILURES.get(ip);
    if (rate && rate.lockUntil > Date.now()) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please wait 15 minutes or use Google Sign-In.'
      });
    }

    const { identifier, password, pin } = req.body || {};
    const db = loadDb();
    const sec = db.adminSecurity || ({} as any);
    const salt = sec.adminPinSalt || DEFAULT_SALT;

    const normId = String(identifier || '').trim().toLowerCase();
    const cleanDigits = normId.replace(/[^0-9]/g, '');
    const validIds = [
      (sec.primaryAdminPhone || '').toLowerCase(),
      (sec.primaryAdminEmail || '').toLowerCase(),
      '01752617360',
      '8801752617360',
      'mamuntv01980@gmail.com',
      'admin@tutorhat.com'
    ];

    const isIdValid = Boolean(
      normId &&
      validIds.some(v => {
        if (!v) return false;
        const vClean = v.replace(/[^0-9]/g, '');
        return normId === v || (cleanDigits.length >= 10 && vClean.endsWith(cleanDigits.slice(-10)));
      })
    );

    const configuredPassHash = sec.adminPasswordHash || process.env.ADMIN_PASSWORD_HASH || '';
    const configuredPinHash = sec.adminPinHash || process.env.ADMIN_PIN_HASH || '';

    let secretMatched = false;
    const inputPass = String(password || '').trim();
    const inputPin = String(pin || '').trim();

    if (inputPass && configuredPassHash.length >= 32) {
      const candidateHash = hashSha256(inputPass, salt);
      if (timingSafeHexMatch(candidateHash, configuredPassHash)) {
        secretMatched = true;
      }
    }

    const pinCandidate = inputPin || (/^\d{4}$/.test(inputPass) ? inputPass : '');
    if (!secretMatched && /^\d{4}$/.test(pinCandidate) && configuredPinHash.length >= 32) {
      const candidatePinHash = hashSha256(pinCandidate, salt);
      if (timingSafeHexMatch(candidatePinHash, configuredPinHash)) {
        secretMatched = true;
      }
    }

    if (isIdValid && secretMatched) {
      ADMIN_AUTH_FAILURES.delete(ip);
      const token = `adm_${crypto.randomBytes(24).toString('hex')}`;
      ACTIVE_ADMIN_TOKENS.set(token, {
        adminId: 'user_admin_01',
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
      });
      return res.json({
        success: true,
        adminId: 'user_admin_01',
        token,
        message: 'Admin authentication verified successfully.'
      });
    }

    const nextCount = (rate?.count || 0) + 1;
    ADMIN_AUTH_FAILURES.set(ip, {
      count: nextCount,
      lockUntil: nextCount >= 5 ? Date.now() + 15 * 60 * 1000 : 0
    });

    return res.status(401).json({
      success: false,
      message: 'সঠিক অ্যাডমিন ইমেইল/নম্বর বা পাসওয়ার্ড/PIN দিন।'
    });
  });

  app.post('/api/admin/security', requireAdminMiddleware, (req: Request, res: Response) => {
    const db = loadDb();
    const {
      primaryAdminPhone,
      primaryAdminEmail,
      adminPasswordHash,
      adminPinHash,
      adminPinSalt,
      twoFactorEnabled
    } = req.body || {};

    db.adminSecurity = {
      ...db.adminSecurity,
      ...(primaryAdminPhone ? { primaryAdminPhone } : {}),
      ...(primaryAdminEmail ? { primaryAdminEmail } : {}),
      ...(adminPasswordHash && String(adminPasswordHash).length >= 32 ? { adminPasswordHash } : {}),
      ...(adminPinHash && String(adminPinHash).length >= 32 ? { adminPinHash } : {}),
      ...(adminPinSalt ? { adminPinSalt } : {}),
      ...(typeof twoFactorEnabled === 'boolean' ? { twoFactorEnabled } : {})
    };
    saveDb(db);
    res.json({
      success: true,
      configured: Boolean(db.adminSecurity.adminPasswordHash || db.adminSecurity.adminPinHash)
    });
  });

  // ==========================================
  // Vite Integration (Dev) or Static Serving
  // ==========================================
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`> TutorHat Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
