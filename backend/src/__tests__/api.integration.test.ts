import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { LocalRepository } from '../shared/local-repository';

describe('EMR-HUP API integration', () => {
  const setup = () => {
    const repo = new LocalRepository();
    const app = createApp(repo);
    return { app, repo };
  };

  it('removes legacy email login/register endpoints and enforces guest + lecturer flow', async () => {
    const { app } = setup();

    // Legacy endpoints are removed (404)
    const oldReg = await request(app).post('/api/auth/register').send({ email: 'a@b.com' });
    expect(oldReg.status).toBe(404);
    const oldLogin = await request(app).post('/api/auth/login').send({ email: 'a@b.com' });
    expect(oldLogin.status).toBe(404);

    // 1. Health check
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    // 2. Reject unauthenticated access
    const unauth = await request(app).get('/api/patients');
    expect(unauth.status).toBe(401);

    // 3. Direct guest entry defaults to student
    const guest = await request(app)
      .post('/api/auth/guest')
      .send({ deviceId: 'sv-integration-01', role: 'student' });
    expect(guest.status).toBe(200);
    expect(guest.body.user.role).toBe('student');
    const studentToken = guest.body.token;

    // 4. Student cannot create CDSS rules, patient cases, or access instructor dashboard
    const forbiddenRule = await request(app)
      .post('/api/cdss/rules')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        drug: 'Aspirin',
        mode: 1,
        level: 1,
        note: 'Test',
        conditions: [[1, 'K25', '', '']],
      });
    expect(forbiddenRule.status).toBe(403);

    const forbiddenInstructor = await request(app)
      .get('/api/instructor/submissions')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbiddenInstructor.status).toBe(403);

    const forbiddenPatient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Test',
        sex: 'Nam',
        age: 50,
        weight: 60,
        height: 165,
        dx: 'I10',
        ward: 'Nội',
        admitDate: '2026-12-30',
      });
    expect(forbiddenPatient.status).toBe(403);

    // 5. Patients list & filter
    const allPatients = await request(app)
      .get('/api/patients')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(allPatients.status).toBe(200);
    expect(allPatients.body.total).toBe(25);

    const activeOnly = await request(app)
      .get('/api/patients?state=active')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(activeOnly.body.items.length).toBe(7);

    // 6. Start practice milestone on Case 5 (discharged case)
    const practiceStart = await request(app)
      .post('/api/practice/BA-26005/start')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ frameIndex: 0 });
    expect(practiceStart.status).toBe(200);
    expect(practiceStart.body.effective.isPractice).toBe(true);
    expect(practiceStart.body.visibleFrames.length).toBe(1);

    // 7. CDSS evaluate + commit block/override
    const blockedCommit = await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: { drug: 'Clarithromycin', dose: '500 mg', route: 'Uống', freq: '2 lần/ngày' },
        decision: 'override',
        reason: 'Trying to override block',
      });
    expect(blockedCommit.status).toBe(400);

    const warnOverrideMissingReason = await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: { drug: 'Ibuprofen', dose: '400 mg', route: 'Uống', freq: 'Khi đau' },
        decision: 'override',
        reason: '',
      });
    expect(warnOverrideMissingReason.status).toBe(400);

    const warnOverrideOk = await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: { drug: 'Ibuprofen', dose: '400 mg', route: 'Uống', freq: 'Khi đau' },
        decision: 'override',
        reason: 'Đã kiểm tra INR và đồng ý theo dõi sát',
      });
    expect(warnOverrideOk.status).toBe(200);
    expect(warnOverrideOk.body.saved).toBe(true);

    // 8. Exercise answer hint is ALWAYS locked for students (even after draft & submit)
    const exBefore = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(exBefore.body.exercise.hintLocked).toBe(true);
    expect(exBefore.body.exercise.selfAssessmentHint).toBeNull();

    await request(app)
      .put('/api/exercises/BA-26001/draft')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ studentName: 'Phạm Minh Tâm', studentCode: '2201999', className: 'Dược K77B', answer: 'Nháp...', refs: '' })
      .expect(200);

    const submitted = await request(app)
      .post('/api/exercises/BA-26001/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        studentName: 'Phạm Minh Tâm',
        studentCode: '2201999',
        className: 'Dược K77B',
        answer: 'Ibuprofen tương tác warfarin tăng nguy cơ chảy máu.',
        refs: 'DailyMed Warfarin',
      });
    expect(submitted.status).toBe(200);
    expect(submitted.body.selfAssessmentHint).toBeNull();
    expect(submitted.body.submission.snapshot.submittedAt).toBeTruthy();
    expect(submitted.body.submission.snapshot.lastEditedAt).toBeTruthy();
    expect(submitted.body.submission.snapshot.practiceActions.length).toBeGreaterThanOrEqual(1);
    expect(submitted.body.submission.snapshot.cdssEvents.length).toBeGreaterThanOrEqual(1);
    const submissionId = submitted.body.submission.id;

    const exAfter = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(exAfter.body.exercise.hintLocked).toBe(true);
    expect(exAfter.body.exercise.selfAssessmentHint).toBeNull();

    // 9. Lecturer login via single password -> sees hint, grades, exports CSV, cleans up, manages patients
    const lecLogin = await request(app)
      .post('/api/auth/lecturer-login')
      .send({ password: process.env.LECTURER_PASSWORD || 'HUP@2026' });
    expect(lecLogin.status).toBe(200);
    const lecToken = lecLogin.body.token;

    const exLecturer = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(exLecturer.body.exercise.hintLocked).toBe(false);
    expect(exLecturer.body.exercise.selfAssessmentHint).toBeTruthy();

    const gradeRes = await request(app)
      .patch(`/api/instructor/submissions/${submissionId}/grade`)
      .set('Authorization', `Bearer ${lecToken}`)
      .send({ score: 9.5, lecturerFeedback: 'Phân tích tốt.' });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.submission.status).toBe('graded');

    const csvRes = await request(app)
      .get('/api/instructor/submissions/export.csv')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Phạm Minh Tâm');

    const bulkDel = await request(app)
      .delete('/api/instructor/submissions?scope=graded')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(bulkDel.status).toBe(200);
    expect(bulkDel.body.deletedCount).toBe(1);

    // 10. Upload PACS image + create/update/delete multi-frame patient case
    const uploadRes = await request(app)
      .post('/api/patients/pacs-upload')
      .set('Authorization', `Bearer ${lecToken}`)
      .send({
        contentType: 'image/png',
        base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.url).toContain('data:image/png;base64,');

    const createdCase = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${lecToken}`)
      .send({
        name: 'Ca Đa Mốc INR',
        sex: 'Nữ',
        age: 64,
        weight: 56,
        height: 158,
        dx: 'I48 • Rung nhĩ',
        ward: 'Nội tim mạch',
        admitDate: '2026-12-27',
        focusMetric: 'INR',
        focusUnit: 'lần',
        hasPacs: true,
        pacsFinding: 'Bóng tim hơi rộng.',
        pacsImageUrl: uploadRes.body.url,
        frames: [
          {
            day: '2026-12-27',
            sampleTime: '06:00',
            reportedTime: '06:45',
            visitTime: '07:00',
            vital: [130, 80, 82, 98, 36.7],
            labs: [4.2, 90, 5.2, 138, 1.2, null],
            focusValue: 1.7,
            meds: [['Warfarin', '2 mg', 'Uống', '18 giờ']],
            stoppedMeds: [],
            evalText: 'Mốc 1',
            plan: 'Theo dõi INR',
          },
          {
            day: '2026-12-29',
            sampleTime: '06:00',
            reportedTime: '06:45',
            visitTime: '07:00',
            vital: [128, 78, 78, 98, 36.6],
            labs: [4.6, 102, 5.1, 139, 1.2, null],
            focusValue: 2.3,
            meds: [['Warfarin', '2 mg', 'Uống', '18 giờ']],
            stoppedMeds: ['Aspirin'],
            evalText: 'Mốc 2',
            plan: 'Giữ liều',
          },
        ],
      });
    expect(createdCase.status).toBe(201);
    expect(createdCase.body.patient.code).toBe('BA-26026');
    expect(createdCase.body.patient.frames[1].hoursOffset).toBe(48);
    expect(createdCase.body.patient.defaultLabs[1]).toBe(102);

    const upd = await request(app)
      .patch('/api/patients/BA-26026')
      .set('Authorization', `Bearer ${lecToken}`)
      .send({ ward: 'Tim mạch can thiệp' });
    expect(upd.status).toBe(200);
    expect(upd.body.patient.ward).toBe('Tim mạch can thiệp');

    const del = await request(app)
      .delete('/api/patients/BA-26026')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(del.status).toBe(200);
  });

  it('protects standard CDSS rules, scopes logs, and rate-limits lecturer login', async () => {
    const { app } = setup();

    // Student creates a CDSS alert log
    const sv = await request(app)
      .post('/api/auth/guest')
      .send({ deviceId: 'sv-log-owner', role: 'student' });
    await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${sv.body.token}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: { drug: 'Ibuprofen', dose: '400 mg', route: 'Uống', freq: 'Khi đau' },
        decision: 'accept',
      });

    // Separate pharmacist guest
    const phGuest = await request(app)
      .post('/api/auth/guest')
      .send({ deviceId: 'ph-other', role: 'student' });
    const badSwitch = await request(app)
      .post('/api/auth/switch-mode')
      .set('Authorization', `Bearer ${phGuest.body.token}`)
      .send({ role: 'lecturer' });
    expect(badSwitch.status).toBe(400);

    const phSwitch = await request(app)
      .post('/api/auth/switch-mode')
      .set('Authorization', `Bearer ${phGuest.body.token}`)
      .send({ role: 'pharmacist' });
    expect(phSwitch.status).toBe(200);
    const phToken = phSwitch.body.token;

    // Cannot spy on other student's CDSS logs
    const phLogs = await request(app)
      .get('/api/cdss/logs')
      .set('Authorization', `Bearer ${phToken}`);
    expect(phLogs.status).toBe(200);
    expect(phLogs.body.total).toBe(0);

    // Cannot modify/delete standard rules
    expect(
      (await request(app).patch('/api/cdss/rules/local-rule-1/toggle').set('Authorization', `Bearer ${phToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).delete('/api/cdss/rules/local-rule-1').set('Authorization', `Bearer ${phToken}`)).status
    ).toBe(403);

    // Can create & delete own custom rule
    const ownRule = await request(app)
      .post('/api/cdss/rules')
      .set('Authorization', `Bearer ${phToken}`)
      .send({
        drug: 'Aspirin',
        mode: 1,
        level: 1,
        note: 'Custom pharmacist rule',
        conditions: [[1, 'K25', '', '']],
        isEnabled: true,
      });
    expect(ownRule.status).toBe(201);
    expect(
      (await request(app).delete(`/api/cdss/rules/${ownRule.body.id}`).set('Authorization', `Bearer ${phToken}`)).status
    ).toBe(200);

    // Lecturer login brute-force rate limit (5 attempts / 15 min)
    for (let i = 0; i < 5; i++) {
      const r = await request(app).post('/api/auth/lecturer-login').send({ password: 'wrong' });
      expect(r.status).toBe(401);
    }
    const blocked = await request(app).post('/api/auth/lecturer-login').send({ password: 'wrong' });
    expect(blocked.status).toBe(429);
  });
});
