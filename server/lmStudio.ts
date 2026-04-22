import {
  parseRestaurantUiIntent,
  restaurantUiIntentJsonSchema,
  type RestaurantUiIntent,
} from '../shared/restaurantIntent';

export const lmStudioBaseUrl = process.env.LM_STUDIO_BASE_URL ?? 'http://localhost:1234/v1';
export const lmStudioModel = process.env.LM_STUDIO_MODEL ?? 'google/gemma-4-e4b';

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export async function listLmStudioModels(): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch(`${lmStudioBaseUrl}/models`);
  } catch (error) {
    throw new Error(
      `Cannot reach LM Studio at ${lmStudioBaseUrl}. Start LM Studio's local server and load ${lmStudioModel}. (${(error as Error).message})`,
    );
  }

  if (!response.ok) {
    throw new Error(`LM Studio returned ${response.status} from /models`);
  }

  const payload = (await response.json()) as { data?: Array<{ id?: string }> };
  return payload.data?.flatMap((model) => (model.id ? [model.id] : [])) ?? [];
}

export async function assertLmStudioReady(): Promise<void> {
  const models = await listLmStudioModels();
  if (!models.includes(lmStudioModel)) {
    throw new Error(
      `LM Studio is reachable, but ${lmStudioModel} is not listed. Available models: ${models.join(', ') || '(none)'}`,
    );
  }
}

export async function generateRestaurantIntent(prompt: string): Promise<RestaurantUiIntent> {
  const response = await fetch(`${lmStudioBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: lmStudioModel,
      messages: [
        {
          role: 'system',
          content: [
            'You convert restaurant-booking requests into compact UI intent JSON.',
            'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
            'Use stable lowercase kebab-case IDs. Include one to four plausible restaurant candidates.',
            'Include one to three primary actions such as confirm-reservation or refine-search.',
          ].join(' '),
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'restaurant_ui_intent',
          strict: true,
          schema: restaurantUiIntentJsonSchema,
        },
      },
      temperature: 0.1,
      max_tokens: 1200,
      stream: false,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`LM Studio returned ${response.status}: ${details}`);
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LM Studio response did not include choices[0].message.content');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new Error(`LM Studio returned non-JSON content: ${(error as Error).message}`);
  }

  return parseRestaurantUiIntent(parsed);
}
