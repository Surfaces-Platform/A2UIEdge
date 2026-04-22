import { assertLmStudioReady, lmStudioBaseUrl, lmStudioModel } from './lmStudio';

try {
  await assertLmStudioReady();
  console.log(`LM Studio ready: ${lmStudioModel} at ${lmStudioBaseUrl}`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
