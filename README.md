# A2UI Local Gemma Spike

Local feasibility spike for rendering an A2UI surface from a local LM Studio model.

The app asks LM Studio's OpenAI-compatible API for a compact restaurant-booking intent JSON object, validates it, deterministically compiles it into A2UI v0.9 messages, and renders the result with the React A2UI renderer.

## Requirements

- Node.js 22+
- npm
- LM Studio local server running at `http://localhost:1234/v1`
- LM Studio model available as `google/gemma-4-e4b`

You can override the LM Studio endpoint or model with:

```bash
LM_STUDIO_BASE_URL=http://localhost:1234/v1
LM_STUDIO_MODEL=google/gemma-4-e4b
```

## Run

Install dependencies if needed:

```bash
npm install
```

Check that LM Studio is reachable and the model is loaded:

```bash
npm run preflight
```

Start the local app and API:

```bash
npm run dev
```

Open the app:

```text
http://127.0.0.1:5173/
```

The dev command starts:

- Vite web app: `http://127.0.0.1:5173/`
- Local API proxy: `http://127.0.0.1:8787/`

## Test And Build

Run unit tests:

```bash
npm test
```

Build the app:

```bash
npm run build
```

## Experiment Flow

1. Enter a restaurant-booking request, such as `Book a table for 2 tomorrow at 7 near Italian food.`
2. Click **Generate**.
3. The backend requests structured JSON from local Gemma through LM Studio.
4. The response is validated as `RestaurantUiIntent`.
5. The compiler emits A2UI v0.9 messages.
6. The React A2UI renderer displays the generated booking surface.
7. Clicking generated action buttons adds A2UI client events to the action log.

## Project Layout

```text
server/   Local Express API and LM Studio client
shared/   Restaurant intent schema and A2UI compiler
src/      React app and diagnostics UI
tests/    Schema and compiler tests
```

