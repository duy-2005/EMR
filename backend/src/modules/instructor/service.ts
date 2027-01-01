import { z } from 'zod';
import { hasText } from '../../shared/clinical-math';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import { UserProfile } from '../../shared/types';

export const gradeSchema = z.object({
  score: z.number().min(0, 'Điểm tối thiểu là 0').max(10, 'Điểm tối đa là 10'),
  lecturerFeedback: z.string().max(5000).optional().default(''),
});

export function createInstructorService(repo: EmrRepository) {
  return {
    async listSubmissions(filter: {
      className?: string;
      patientCode?: string;
      status?: string;
      q?: string;
    }) {
      const all = await repo.getAllSubmissions();
      const items = all.filter((s) => {
        if (filter.className && s.className !== filter.className) return false;
        if (filter.patientCode && s.patientCode !== filter.patientCode.toUpperCase()) return false;
        if (filter.status && s.status !== filter.status) return false;
        if (
          filter.q &&
          !hasText(
            `${s.studentName} ${s.studentCode} ${s.patientCode} ${s.exerciseTitle || ''} ${s.userEmail || ''}`,
            filter.q
          )
        ) {
          return false;
        }
        return true;
      });
      const classes = Array.from(
        new Set(all.map((s) => s.className).filter((c): c is string => Boolean(c)))
      ).sort();
      return { total: items.length, classes, items };
    },

    async grade(user: UserProfile, id: string, input: z.infer<typeof gradeSchema>) {
      const existing = await repo.getSubmissionById(id);
      if (!existing) throw new AppError(404, 'Không tìm thấy bài nộp.');
      const updated = await repo.gradeSubmission(id, {
        score: input.score,
        lecturerFeedback: input.lecturerFeedback.trim(),
        gradedBy: user.id,
      });
      if (!updated) throw new AppError(404, 'Không tìm thấy bài nộp.');
      return { submission: updated };
    },

    async getStats() {
      const [profiles, exercises, submissions, logs] = await Promise.all([
        repo.listProfiles(),
        repo.getExercises(),
        repo.getAllSubmissions(),
        repo.getCdssLogs(),
      ]);
      const studentCount = profiles.filter((p) => p.role === 'student').length;
      const submittedCount = submissions.filter(
        (s) => s.status === 'submitted' || s.status === 'graded'
      ).length;
      const gradedCount = submissions.filter((s) => s.status === 'graded').length;
      const avgScoreRows = submissions.filter((s) => s.score != null);
      const averageScore = avgScoreRows.length
        ? Number(
            (
              avgScoreRows.reduce((sum, s) => sum + Number(s.score || 0), 0) /
              avgScoreRows.length
            ).toFixed(2)
          )
        : null;

      const byExercise = exercises.map((ex) => {
        const exSubs = submissions.filter((s) => s.exerciseId === ex.id);
        return {
          patientCode: ex.patientCode,
          caseIndex: ex.caseIndex,
          title: ex.title,
          submitted: exSubs.filter((s) => s.status === 'submitted' || s.status === 'graded').length,
          graded: exSubs.filter((s) => s.status === 'graded').length,
        };
      });

      return {
        studentCount,
        exerciseCount: exercises.length,
        submittedCount,
        gradedCount,
        averageScore,
        cdssAlertCount: logs.length,
        byExercise,
      };
    },
  };
}
