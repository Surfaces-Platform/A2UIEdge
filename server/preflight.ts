import {
  assertLlmProviderReady,
  codexModel,
  defaultLlmProvider,
  lmStudioBaseUrl,
  lmStudioModel,
} from './lmStudio';
import { assertAjkitLoopbackReady } from './ajkitProfiles';

try {
  await assertLlmProviderReady({
    llmProvider: defaultLlmProvider,
    codexModel,
    lmStudioModel,
  });
  if (defaultLlmProvider === 'codex-cli') {
    console.log(`Codex CLI ready: ${codexModel}`);
  } else {
    console.log(`LM Studio ready: ${lmStudioModel} at ${lmStudioBaseUrl}`);
  }
  if (process.env.A2UI_AJKIT_REQUIRE_LOOPBACK === '1') {
    const endpoint = await assertAjkitLoopbackReady();
    console.log(`AJKit loopback MCP ready: ${endpoint}`);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
