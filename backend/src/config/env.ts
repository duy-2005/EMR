import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export type DataMode = 'supabase' | 'local';

const rawNodeEnv = process.env.NODE_ENV || 'development';
const rawDataMode = (process.env.DATA_MODE || 'supabase').toLowerCase();
const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

let effectiveMode: DataMode;

if (rawDataMode === 'local') {
  effectiveMode = 'local';
} else if (supabaseUrl && supabaseServiceRoleKey) {
  effectiveMode = 'supabase';
} else if (rawNodeEnv === 'production') {
  throw new Error(
    'Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong môi trường production với DATA_MODE=supabase.'
  );
} else {
  console.warn(
    '[EMR-HUP] Thiếu SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY -> tự động chuyển sang DATA_MODE=local (dữ liệu seed trong bộ nhớ).'
  );
  effectiveMode = 'local';
}

const jwtSecret =
  (process.env.JWT_SECRET || process.env.LOCAL_JWT_SECRET || '').trim() ||
  'dev-emr-hup-secret-change-me';
const lecturerPassword = (process.env.LECTURER_PASSWORD || '').trim() || 'HUP@2026';

if (rawNodeEnv === 'production') {
  if (!process.env.JWT_SECRET || jwtSecret.length < 24 || jwtSecret.includes('dev-emr-hup')) {
    throw new Error('Production yêu cầu JWT_SECRET mạnh (tối thiểu 24 ký tự).');
  }
  if (!process.env.LECTURER_PASSWORD || lecturerPassword === 'HUP@2026' || lecturerPassword.length < 8) {
    throw new Error(
      'Production yêu cầu đặt LECTURER_PASSWORD riêng (tối thiểu 8 ký tự, khác mặc định HUP@2026).'
    );
  }
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: rawNodeEnv,
  dataMode: effectiveMode,
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  supabaseUrl,
  supabaseAnonKey: supabaseAnonKey || supabaseServiceRoleKey,
  supabaseServiceRoleKey,
  jwtSecret,
  localJwtSecret: jwtSecret,
  lecturerPassword,
  allowRoleSelectionOnRegister: rawNodeEnv !== 'production' || process.env.ALLOW_ROLE_SELECTION === 'true',
};
