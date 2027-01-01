import { createApp } from './app';
import { env } from './config/env';
import { LocalRepository } from './shared/local-repository';
import { EmrRepository } from './shared/repository';
import { SupabaseRepository } from './shared/supabase-repository';

function buildRepository(): EmrRepository {
  if (env.dataMode === 'supabase') {
    return new SupabaseRepository();
  }
  return new LocalRepository();
}

const repo = buildRepository();
const app = createApp(repo);

app.listen(env.port, () => {
  console.log(
    `[EMR-HUP Backend] Listening on http://localhost:${env.port} (mode=${repo.mode}, env=${env.nodeEnv})`
  );
  if (repo.mode === 'local') {
    console.log(
      '[EMR-HUP Backend] Local mode active: open frontend directly as Student/Pharmacist, Lecturer password from LECTURER_PASSWORD (default: HUP@2026).'
    );
  }
});
