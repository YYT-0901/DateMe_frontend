# DateMe frontend

The browser application uses React, TypeScript, and Vite. It supports Simplified
Chinese (`zh-CN`, default) and English (`en`), with a language switch button in
the top bar (both before and after sign-in) and a language selector under
Preferences. Language preference is stored in browser `localStorage` and sent
via the `X-DateMe-Language` header. Shared CSS tokens provide the slate, cream,
coral, and amber palette, beveled surfaces, and pixel typography inspired by the
[visual reference](https://poke-ex.lozumi.com/).

## Development

Start the Go application from the sibling `DateMe_backend` directory. Then run
these commands from `DateMe_frontend` using Node 20.19+ within 20.x, or Node 22.12+.

```powershell
npm ci
npm run dev
```

Open the URL printed by Vite. Requests under `/api` go to
`http://127.0.0.1:8080` by default. Set `DATEME_BACKEND_URL` before starting Vite
to use another local backend port. The proxy preserves the browser-facing host
for the Go server's local Origin check.

Run `npm run build` to type-check and produce `dist/`. Go loads the sibling
build when started from its backend directory. A deployment can set
`-frontend <path-to-dist>` explicitly. Restart Go after replacing the build so
its loaded index and the asset hashes match.

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/app/` | Navigation, dialogs, page-resource cache, and refresh lifecycle |
| `src/api/` | Typed browser API contract and fetch client |
| `src/components/` | Shared controls, dialogs, field labels, and action feedback |
| `src/features/` | Authentication, calendar, bookings, friends, notifications, and settings |
| `src/lib/` | Time zone helpers, projection selectors, and UI error messages |
| `src/styles/` | Primitive and semantic tokens, shared component styles, and responsive layouts |

The browser loads the application shell first, then requests only the active
page. A friend's weekly calendar is fetched only after that member is selected.
It uses the server's scoped projections and HttpOnly session cookie. 
`src/features/assistant/CalendarSprite.tsx` adds the signed-in calendar sprite,
in-memory chat, and explicit action confirmation cards. Configure the compatible
model API only in the backend `.env` (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`,
`AI_TIMEOUT_SECONDS`, `AI_CHAT_RATE_LIMIT`); never add provider keys to `VITE_*`.
The sprite sends messages to DateMe's session/CSRF-protected `/api/assistant`
endpoints. Model-generated drafts do not execute until the user confirms a card.
`SpriteDrawer.tsx` provides a right-side, resizable desktop drawer and a full-screen
mobile view. `src/api/assistant.ts` consumes SSE incrementally; `AssistantMarkdown.tsx`
renders typed Markdown using pinned react-markdown and remark-gfm dependencies,
with raw HTML and images disabled. Stopping or closing cancels the model request;
interrupted turns retain the user's request and partial reply in later context,
marked as incomplete with no operation executed, so follow-up details can continue the request.
The CSRF
token lives in the page-resource cache. A newly issued AI
credential lives only in the mounted settings view until dismissed or left.
