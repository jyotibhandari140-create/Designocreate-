import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createStarterProject } from '../engine/samples';
import {
  BACKUP_FORMAT,
  buildBackupPayload,
  computeTextSha256,
  migrateProjectRecord,
  serializeBackupCanonical,
  verifyBackupPayload,
  verifyProjectWriteMatches,
} from './migrations';

describe('Project migrations & recoverable backup verification', () => {
  it('migrates older project records incrementally while preserving creative content', () => {
    const starter = createStarterProject();
    const res = migrateProjectRecord(starter, {
      targetVersion: 2,
      migrations: {
        1: (doc) => ({
          ...doc,
          metadata: { ...(doc.metadata as Record<string, unknown> | undefined), migratedFlag: true },
        }),
      },
    });
    assert.equal(res.ok, true);
    assert.equal(res.migrated, true);
    assert.equal(res.fromVersion, 1);
    assert.equal(res.toVersion, 2);
    assert.equal(res.project?.layers.length, starter.layers.length);
    assert.equal(res.project?.assets.length, starter.assets.length);
    assert.equal(res.project?.metadata?.migratedFlag, true);
  });

  it('rolls back cleanly and preserves original record when a migration throws', () => {
    const starter = createStarterProject();
    const res = migrateProjectRecord(starter, {
      targetVersion: 2,
      migrations: {
        1: () => {
          throw new Error('Simulated migration failure');
        },
      },
    });
    assert.equal(res.ok, false);
    assert.equal(res.migrated, false);
    assert.equal(res.restored, true);
    assert.ok(res.rollbackRecord);
    assert.equal((res.rollbackRecord as { name: string }).name, starter.name);
    assert.match(res.error ?? '', /Simulated migration failure/);
  });

  it('rejects projects from newer unsupported schemas without modifying them', () => {
    const starter = createStarterProject();
    const future = { ...starter, schemaVersion: 99 };
    const res = migrateProjectRecord(future);
    assert.equal(res.ok, false);
    assert.equal(res.restored, true);
    assert.equal((res.rollbackRecord as { schemaVersion: number }).schemaVersion, 99);
  });

  it('builds and verifies SHA-256 backup payloads and detects tampering', async () => {
    const starter = createStarterProject();
    const backup = buildBackupPayload({
      id: 'bkp_test_1',
      reason: 'pre_update',
      appVersion: '1.2.1',
      projects: [starter],
      meta: { lastActiveProjectId: starter.id },
      settings: { 'designocreate:auto_update_enabled': 'true' },
    });
    backup.checksumSha256 = await computeTextSha256(serializeBackupCanonical(backup));

    assert.equal(backup.format, BACKUP_FORMAT);
    const valid = await verifyBackupPayload(backup);
    assert.equal(valid.ok, true);

    const tampered = {
      ...backup,
      projects: [{ ...starter, name: 'Tampered Project' }],
    };
    const invalid = await verifyBackupPayload(tampered);
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.match(invalid.error, /checksum mismatch/i);
    }
  });

  it('confirms project write integrity before updates proceed', () => {
    const starter = createStarterProject();
    assert.equal(verifyProjectWriteMatches(starter, starter), true);
    assert.equal(verifyProjectWriteMatches(starter, null), false);
    assert.equal(
      verifyProjectWriteMatches(starter, { ...starter, layers: starter.layers.slice(1) }),
      false,
    );
    assert.equal(verifyProjectWriteMatches(starter, { ...starter, updatedAt: starter.updatedAt + 1 }), false);
  });
});
