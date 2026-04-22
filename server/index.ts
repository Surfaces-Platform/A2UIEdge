import express from 'express';
import { ZodError } from 'zod';
import { compileRestaurantIntentToA2ui } from '../shared/a2uiCompiler';
import { assertLmStudioReady, generateRestaurantIntent, lmStudioModel } from './lmStudio';

const app = express();
const port = Number(process.env.PORT ?? 8787);

app.use(express.json({ limit: '64kb' }));

app.get('/api/health', async (_request, response) => {
  try {
    await assertLmStudioReady();
    response.json({ ok: true, model: lmStudioModel });
  } catch (error) {
    response.status(503).json({ ok: false, error: (error as Error).message });
  }
});

app.post('/api/generate-ui', async (request, response) => {
  const prompt = request.body?.prompt;
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    response.status(400).json({ error: 'Request body must include a non-empty string prompt.' });
    return;
  }

  const startedAt = performance.now();
  try {
    await assertLmStudioReady();
    const intent = await generateRestaurantIntent(prompt.trim());
    const a2uiMessages = compileRestaurantIntentToA2ui(intent);
    response.json({
      intent,
      a2uiMessages,
      metrics: {
        latencyMs: Math.round(performance.now() - startedAt),
        model: lmStudioModel,
      },
    });
  } catch (error) {
    const status = error instanceof ZodError ? 422 : 502;
    response.status(status).json({
      error: error instanceof ZodError ? 'Model output failed RestaurantUiIntent validation.' : (error as Error).message,
      details: error instanceof ZodError ? error.flatten() : undefined,
    });
  }
});

app.listen(port, '127.0.0.1', () => {
  console.log(`A2UI local Gemma API listening on http://127.0.0.1:${port}`);
});
