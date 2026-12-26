import { createApp } from './app.js';
import { getEnvConfig } from './config/env.js';

const envConfig = getEnvConfig();
const app = createApp({ envConfig });

app.listen(envConfig.port, () => {
  console.log(`Cart Optimizer API listening on http://localhost:${envConfig.port}`);
  console.log(
    `Sarvam Document AI: ${
      envConfig.sarvam.configured ? 'API key loaded' : 'SARVAM_API_KEY not configured'
    } | config_id=${envConfig.sarvam.configId} | upload_mode=${envConfig.sarvam.uploadMode}`
  );
});
