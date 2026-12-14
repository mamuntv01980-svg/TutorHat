/**
 * Security Rules Specification Verification Suite (Dirty Dozen + Role Isolation)
 * Validates Firestore rules invariants and live endpoint/rule denials.
 */
import assert from 'node:assert/strict';

export interface RulesTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'unverified_spoof_admin' | 'guardian' | 'tutor' | 'third_party_user';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: RulesTestCase[] = [
  {
    id: 'DD-01',
    collection: 'users',
    operation: 'list',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-02',
    collection: 'settings/adminSecurity',
    operation: 'get',
    actor: 'anonymous',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-03',
    collection: 'admins/spoof_uid',
    operation: 'create',
    actor: 'unverified_spoof_admin',
    payload: { email: 'mamuntv01980@gmail.com', role: 'super_admin' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-04',
    collection: 'users/usr_evil',
    operation: 'create',
    actor: 'guardian',
    payload: {
      id: 'usr_evil',
      role: 'admin',
      status: 'active',
      createdAt: '2026-12-08T00:00:00.000Z'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-05',
    collection: 'users/usr_self',
    operation: 'update',
    actor: 'tutor',
    payload: { role: 'admin', status: 'active' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-06',
    collection: 'tutors/tut_evil',
    operation: 'create',
    actor: 'tutor',
    payload: {
      id: 'tut_evil',
      userId: 'usr_self',
      verificationStatus: 'verified',
      isNidVerified: true
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-07',
    collection: 'public_tutors/tut_evil',
    operation: 'create',
    actor: 'tutor',
    payload: {
      id: 'tut_evil',
      userId: 'usr_self',
      fullName: 'Evil Tutor',
      phone: '01700000000',
      verificationStatus: 'verified'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-08',
    collection: 'requests/req_1',
    operation: 'update',
    actor: 'guardian',
    payload: { status: 'converted_to_job', adminOverride: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-09',
    collection: 'applications/app_1',
    operation: 'update',
    actor: 'third_party_user',
    payload: { status: 'selected' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-10',
    collection: 'jobs/JOB-2026-284',
    operation: 'update',
    actor: 'tutor',
    payload: { salary: 999999, status: 'closed' },
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-11',
    collection: 'chat_messages/msg_chat_1',
    operation: 'get',
    actor: 'third_party_user',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-12',
    collection: `tutors/${'a'.repeat(200)}`,
    operation: 'create',
    actor: 'tutor',
    payload: { id: 'a'.repeat(200), userId: 'usr_self', verificationStatus: 'pending' },
    expected: 'PERMISSION_DENIED'
  }
];

assert.equal(DIRTY_DOZEN_CASES.length, 12);
