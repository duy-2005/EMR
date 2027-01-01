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

  it('supports auth, RBAC, patient filtering, practice milestone, CDSS commit, exercise hint lock/unlock, and grading', async () => {
    const { app } = setup();

    // 1. Health check
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    // 2. Reject unauthenticated access
    const unauth = await request(app).get('/api/patients');
    expect(unauth.status).toBe(401);

    // 3. Register a new student
    const reg = await request(app).post('/api/auth/register').send({
      email: 'sv.test@hup.edu.vn',
      password: 'Password123!',
      fullName: 'Phạm Minh Tâm',
      studentCode: '2201999',
      className: 'Dược K77B',
      role: 'student',
    });
    expect(reg.status).toBe(201);
    const studentToken = reg.body.token;

    // 4. Student cannot create CDSS rules or access instructor dashboard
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
        candidateMed: {
          drug: 'Clarithromycin',
          dose: '500 mg',
          route: 'Uống',
          freq: '2 lần/ngày',
        },
        decision: 'override',
        reason: 'Trying to override block',
      });
    expect(blockedCommit.status).toBe(400);

    const warnOverrideMissingReason = await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: {
          drug: 'Ibuprofen',
          dose: '400 mg',
          route: 'Uống',
          freq: 'Khi đau',
        },
        decision: 'override',
        reason: '',
      });
    expect(warnOverrideMissingReason.status).toBe(400);

    const warnOverrideOk = await request(app)
      .post('/api/cdss/commit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        patientCode: 'BA-26001',
        candidateMed: {
          drug: 'Ibuprofen',
          dose: '400 mg',
          route: 'Uống',
          freq: 'Khi đau',
        },
        decision: 'override',
        reason: 'Đã kiểm tra INR và đồng ý theo dõi sát',
      });
    expect(warnOverrideOk.status).toBe(200);
    expect(warnOverrideOk.body.saved).toBe(true);

    // 8. Exercise hint is LOCKED before submission
    const exBefore = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(exBefore.status).toBe(200);
    expect(exBefore.body.exercise.hintLocked).toBe(true);
    expect(exBefore.body.exercise.selfAssessmentHint).toBeNull();

    // 9. Save draft -> hint still locked
    await request(app)
      .put('/api/exercises/BA-26001/draft')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ answer: 'Đang viết nháp...', refs: '' })
      .expect(200);

    const exDraft = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(exDraft.body.exercise.hintLocked).toBe(true);

    // 10. Submit -> hint unlocked!
    const submitted = await request(app)
      .post('/api/exercises/BA-26001/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answer: 'Ibuprofen tương tác warfarin tăng nguy cơ chảy máu; clarithromycin bị chặn với simvastatin.',
        refs: 'DailyMed Warfarin\nTài liệu CDSS HUP',
      });
    expect(submitted.status).toBe(200);
    expect(submitted.body.selfAssessmentHint).toBeTruthy();
    const submissionId = submitted.body.submission.id;

    // 11. Login as lecturer and grade submission
    const lecLogin = await request(app).post('/api/auth/login').send({
      email: 'lecturer@hup.edu.vn',
      password: 'Password123!',
    });
    expect(lecLogin.status).toBe(200);
    const lecToken = lecLogin.body.token;

    const gradeRes = await request(app)
      .patch(`/api/instructor/submissions/${submissionId}/grade`)
      .set('Authorization', `Bearer ${lecToken}`)
      .send({ score: 9.5, lecturerFeedback: 'Phân tích rõ ràng, dẫn nguồn tốt.' });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.submission.status).toBe('graded');
    expect(gradeRes.body.submission.score).toBe(9.5);

    // 12. Pharmacist can create & toggle CDSS rule and see logs
    const phLogin = await request(app).post('/api/auth/login').send({
      email: 'pharmacist@hup.edu.vn',
      password: 'Password123!',
    });
    const phToken = phLogin.body.token;
    const ruleCreated = await request(app)
      .post('/api/cdss/rules')
      .set('Authorization', `Bearer ${phToken}`)
      .send({
        drug: 'Aspirin',
        mode: 1,
        level: 1,
        note: 'Lưu ý nguy cơ xuất huyết tiêu hóa ở bệnh nhân loét dạ dày',
        conditions: [[1, 'K25', '', '']],
        isEnabled: true,
      });
    expect(ruleCreated.status).toBe(201);

    const logsRes = await request(app)
      .get('/api/cdss/logs')
      .set('Authorization', `Bearer ${phToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.total).toBeGreaterThanOrEqual(1);
  });
});
