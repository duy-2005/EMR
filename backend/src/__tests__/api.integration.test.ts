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

    // 10. Submit -> answer hint STILL locked for students!
    const submitted = await request(app)
      .post('/api/exercises/BA-26001/submit')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answer: 'Ibuprofen tương tác warfarin tăng nguy cơ chảy máu; clarithromycin bị chặn với simvastatin.',
        refs: 'DailyMed Warfarin\nTài liệu CDSS HUP',
      });
    expect(submitted.status).toBe(200);
    expect(submitted.body.selfAssessmentHint).toBeNull();
    expect(submitted.body.submission.snapshot.submittedAt).toBeTruthy();
    expect(submitted.body.submission.snapshot.lastEditedAt).toBeTruthy();
    expect(submitted.body.submission.snapshot.practiceActions.length).toBeGreaterThanOrEqual(1);
    expect(submitted.body.submission.snapshot.cdssEvents.length).toBeGreaterThanOrEqual(1);
    const submissionId = submitted.body.submission.id;

    // Double check GET /api/exercises/BA-26001 still hides hint from student after submit
    const exAfterStudent = await request(app)
      .get('/api/exercises/BA-26001')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(exAfterStudent.body.exercise.hintLocked).toBe(true);
    expect(exAfterStudent.body.exercise.selfAssessmentHint).toBeNull();

    // 11. Login as lecturer -> lecturer CAN see answer hint and grade submission
    const lecLogin = await request(app).post('/api/auth/login').send({
      email: 'lecturer@hup.edu.vn',
      password: 'Password123!',
    });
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
      .send({ score: 9.5, lecturerFeedback: 'Phân tích rõ ràng, dẫn nguồn tốt.' });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.submission.status).toBe('graded');
    expect(gradeRes.body.submission.score).toBe(9.5);

    // Lecturer can export grades CSV and clear graded submissions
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

    // Pharmacist cannot see other students' CDSS logs; Lecturer sees all logs
    const phLogsRes = await request(app)
      .get('/api/cdss/logs')
      .set('Authorization', `Bearer ${phToken}`);
    expect(phLogsRes.status).toBe(200);
    expect(phLogsRes.body.total).toBe(0);

    const lecLogsRes = await request(app)
      .get('/api/cdss/logs')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(lecLogsRes.status).toBe(200);
    expect(lecLogsRes.body.total).toBeGreaterThanOrEqual(1);

    // 13. Student cannot create patient case (403)
    const studentCreatePatient = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        name: 'Bệnh nhân test quyền',
        sex: 'Nam',
        age: 50,
        weight: 60,
        height: 165,
        dx: 'I10 • Tăng huyết áp',
        ward: 'Nội tim mạch',
        admitDate: '2026-12-30',
      });
    expect(studentCreatePatient.status).toBe(403);

    // 14. Lecturer can create, update, and delete a patient case + exercise
    const createdCase = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${lecToken}`)
      .send({
        name: 'Ngô Văn Test',
        sex: 'Nam',
        age: 62,
        weight: 68,
        height: 170,
        dx: 'I10 • Tăng huyết áp|E11 • Đái tháo đường típ 2',
        allergies: 'Penicillin',
        ward: 'Nội tim mạch',
        story: 'Vào viện kiểm tra huyết áp.',
        admitDate: '2026-12-30',
        defaultMeds: [['Amlodipin', '5 mg', 'Uống', 'Buổi sáng']],
        exercise: {
          title: 'Đánh giá phác đồ hạ áp',
          prompt: 'Nhận xét đơn thuốc hiện tại của bệnh nhân.',
          selfAssessmentHint: 'Kiểm tra mục tiêu huyết áp và phối hợp thuốc.',
        },
      });
    expect(createdCase.status).toBe(201);
    expect(createdCase.body.patient.code).toBe('BA-26026');

    const afterCreateList = await request(app)
      .get('/api/patients')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(afterCreateList.body.total).toBe(26);

    const updatedCase = await request(app)
      .patch('/api/patients/BA-26026')
      .set('Authorization', `Bearer ${lecToken}`)
      .send({ ward: 'Tim mạch can thiệp' });
    expect(updatedCase.status).toBe(200);
    expect(updatedCase.body.patient.ward).toBe('Tim mạch can thiệp');

    const delCase = await request(app)
      .delete('/api/patients/BA-26026')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(delCase.status).toBe(200);

    const afterDelList = await request(app)
      .get('/api/patients')
      .set('Authorization', `Bearer ${lecToken}`);
    expect(afterDelList.body.total).toBe(25);
  });

  it('supports direct guest entry, student/pharmacist switching without password, and single-password lecturer login', async () => {
    const { app } = setup();

    // 1. Direct guest entry defaults to student
    const guestRes = await request(app)
      .post('/api/auth/guest')
      .send({ deviceId: 'test-browser-123', role: 'student' });
    expect(guestRes.status).toBe(200);
    expect(guestRes.body.user.role).toBe('student');
    const studentToken = guestRes.body.token;

    // 2. Guest cannot switch directly to lecturer
    const badSwitch = await request(app)
      .post('/api/auth/switch-mode')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ role: 'lecturer' });
    expect(badSwitch.status).toBe(400);

    // 3. Guest can switch to pharmacist without password
    const phSwitch = await request(app)
      .post('/api/auth/switch-mode')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ role: 'pharmacist' });
    expect(phSwitch.status).toBe(200);
    expect(phSwitch.body.user.role).toBe('pharmacist');
    const phToken = phSwitch.body.token;

    // Pharmacist can create CDSS rule, cannot create patient case
    const phRule = await request(app)
      .post('/api/cdss/rules')
      .set('Authorization', `Bearer ${phToken}`)
      .send({
        drug: 'Ibuprofen',
        mode: 1,
        level: 1,
        note: 'Test pharmacist switch',
        conditions: [[1, 'K25', '', '']],
        isEnabled: true,
      });
    expect(phRule.status).toBe(201);

    const phPatientForbidden = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${phToken}`)
      .send({
        name: 'Forbidden',
        sex: 'Nam',
        age: 40,
        weight: 60,
        height: 165,
        dx: 'I10',
        ward: 'Nội',
        admitDate: '2026-12-30',
      });
    expect(phPatientForbidden.status).toBe(403);

    // Guest pharmacist CANNOT toggle or delete standard seeded CDSS rules
    const toggleStd = await request(app)
      .patch('/api/cdss/rules/local-rule-1/toggle')
      .set('Authorization', `Bearer ${phToken}`);
    expect(toggleStd.status).toBe(403);
    const deleteStd = await request(app)
      .delete('/api/cdss/rules/local-rule-1')
      .set('Authorization', `Bearer ${phToken}`);
    expect(deleteStd.status).toBe(403);

    // 4. Lecturer login via single password (wrong password works until rate limit of 5)
    const badLec = await request(app)
      .post('/api/auth/lecturer-login')
      .send({ password: 'wrong-password' });
    expect(badLec.status).toBe(401);

    const okLec = await request(app)
      .post('/api/auth/lecturer-login')
      .send({ password: process.env.LECTURER_PASSWORD || 'HUP@2026' });
    expect(okLec.status).toBe(200);
    expect(okLec.body.user.role).toBe('lecturer');

    // Rate limit brute-force protection: remaining attempts quickly trigger 429
    for (let i = 0; i < 3; i++) {
      await request(app).post('/api/auth/lecturer-login').send({ password: 'wrong' });
    }
    const rateLimited = await request(app)
      .post('/api/auth/lecturer-login')
      .send({ password: 'wrong' });
    expect(rateLimited.status).toBe(429);

    const lecStats = await request(app)
      .get('/api/instructor/stats')
      .set('Authorization', `Bearer ${okLec.body.token}`);
    expect(lecStats.status).toBe(200);

    // 5. Upload PACS image + create multi-frame case with INR focusMetric
    const uploadRes = await request(app)
      .post('/api/patients/pacs-upload')
      .set('Authorization', `Bearer ${okLec.body.token}`)
      .send({
        contentType: 'image/png',
        base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.url).toContain('data:image/png;base64,');

    const multiFrameRes = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${okLec.body.token}`)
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
            evalText: 'Mốc 1 nhập viện',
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
            evalText: 'Mốc 2 kiểm tra lại',
            plan: 'Giữ liều Warfarin',
          },
        ],
      });
    expect(multiFrameRes.status).toBe(201);
    expect(multiFrameRes.body.patient.frames.length).toBe(2);
    expect(multiFrameRes.body.patient.frames[1].hoursOffset).toBe(48);
    expect(multiFrameRes.body.patient.defaultLabs[1]).toBe(102);
    expect(multiFrameRes.body.patient.pacsImageUrl).toBe(uploadRes.body.url);
  });
});
