import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../shared/local-repository';
import { EmrRepository } from '../../shared/repository';
import { UserRole } from '../../shared/types';

export const registerSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  fullName: z.string().min(2, 'Vui lòng nhập họ và tên'),
  studentCode: z.string().max(40).optional().nullable(),
  className: z.string().max(80).optional().nullable(),
  role: z.enum(['student', 'pharmacist', 'lecturer']).optional(),
});

export const loginSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2, 'Vui lòng nhập họ và tên').optional(),
  studentCode: z.string().max(40).optional().nullable(),
  className: z.string().max(80).optional().nullable(),
});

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
    async register(input: z.infer<typeof registerSchema>) {
      const requestedRole: UserRole =
        env.allowRoleSelectionOnRegister && input.role ? input.role : 'student';
      if (input.role && input.role !== 'student' && !env.allowRoleSelectionOnRegister) {
        throw new AppError(403, 'Chỉ tài khoản quản trị mới được cấp vai trò nâng cao.');
      }
      return repo.registerUser({
        email: input.email,
        password: input.password,
        fullName: input.fullName,
        studentCode: input.studentCode ?? null,
        className: input.className ?? null,
        role: requestedRole,
      });
    },

    async login(input: z.infer<typeof loginSchema>) {
      return repo.loginUser(input.email, input.password);
    },

    async guest(input: z.infer<typeof guestSchema>) {
      return repo.createOrResumeGuest(input.deviceId, input.role);
    },

    async switchMode(userId: string, input: z.infer<typeof switchModeSchema>) {
      return repo.switchGuestMode(userId, input.role);
    },

    async lecturerLogin(input: z.infer<typeof lecturerLoginSchema>) {
      return repo.loginLecturerWithPassword(input.password);
    },

    async updateMe(userId: string, input: z.infer<typeof updateProfileSchema>) {
      return repo.updateUserProfile(userId, input);
    },
  };
}
