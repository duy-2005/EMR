import { z } from 'zod';
import { EmrRepository } from '../../shared/repository';

export const guestSchema = z.object({
  deviceId: z.string().max(80).optional().default(''),
  role: z.enum(['student', 'pharmacist']).optional().default('student'),
});

export const switchModeSchema = z.object({
  role: z.enum(['student', 'pharmacist']),
});

export const lecturerLoginSchema = z.object({
  password: z.string().min(1, 'Vui lòng nhập mật khẩu giảng viên'),
});

export function createAuthService(repo: EmrRepository) {
  return {
    async guest(input: z.infer<typeof guestSchema>) {
      return repo.createOrResumeGuest(input.deviceId, input.role);
    },

    async switchMode(userId: string, input: z.infer<typeof switchModeSchema>) {
      return repo.switchGuestMode(userId, input.role);
    },

    async lecturerLogin(input: z.infer<typeof lecturerLoginSchema>) {
      return repo.loginLecturerWithPassword(input.password);
    },
  };
}
