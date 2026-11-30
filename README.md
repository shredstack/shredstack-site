# shredstack-site
ShredStack Sarah's Personal Site

## Setup

Install dependencies:
```bash
npm install
```

Run website locally:
```bash
npm run dev
```

## Neon (postgres database)

Use Vercel's integration with Neon to connect a new postgres database to your shredstack-site Vercel project. The instructions are really good. Once you've pulled your environment variables from Vercel, you should be able to start your local Neon db and apply migrations.

Run Neon locally:
```bash
npm run db:studio
```

Apply migrations:
```bash
npm run db:migrate
```

## Blog writing assistant (admin)

The blog editor at `/admin/blog` has an AI writing assistant (OpenAI) that helps fill
`[SARAH: ...]` placeholders from your notes, rewrite a selection, and review a whole draft.
It only suggests; you accept each change, and nothing is saved until you click Save.

Environment variables (`.env.local` and Vercel):

| Variable | Required | Default |
|---|---|---|
| `OPENAI_API_KEY` | yes | none |
| `OPENAI_MODEL` | no | `gpt-6.2-sol` |
| `OPENAI_REASONING_EFFORT` | no | `low` (set it to an empty string for models without reasoning) |


