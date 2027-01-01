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
      '[EMR-HUP Backend] Demo accounts (password: Password123!): student@hup.edu.vn, pharmacist@hup.edu.vn, lecturer@hup.edu.vn'
    );
  }
});
