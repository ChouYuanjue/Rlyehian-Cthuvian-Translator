# Deploy Nglui on a server

Run `npm start` with Node.js 22+. The standalone app uses the same grammar and translation handler as the Netlify version, without requiring the Netlify CLI, a database, or Node dependencies. It does not read the Netlify-hosted learned-term registry. A standalone deployment can enable its own private translation memory.

The service binds to `127.0.0.1:18469` by default. Put it behind an HTTPS reverse proxy such as Cloudflare Tunnel; set `SITE_ORIGIN` to the exact public URL origin, without a trailing slash. `GET /healthz` checks the local process; it does not contact the model.

The TLS proxy must replace the incoming X-Forwarded-Proto header with its verified request scheme. For the configured HTTPS hostname, a plain HTTP page request redirects to HTTPS and an HTTP request with credentials or a body is refused. The loopback health check stays on HTTP.

The homepage and both rule-based translation directions work without any credentials. To offer anonymous model assistance on an HTTPS deployment, set these in the private service environment:

~~~dotenv
LLM_API_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-v4-flash
LLM_API_KEY=
NGLUI_PUBLIC_AI=true
~~~

Keep the provider key on the server. Visitors do not need an access code in public mode. The trusted Cloudflare tunnel must provide its own CF-Connecting-IP header; ordinary forwarding headers are ignored. To handle bursts, AI translation accepts twelve requests per visitor IP in a rolling minute. It has no shared or daily request quota. When rate limited, visitors can still get the rule-based result. For a private deployment, omit NGLUI_PUBLIC_AI and use a separate LLM_GATE_TOKEN with at least 16 characters.

On a systemd host, use a dedicated unprivileged service identity and an `EnvironmentFile` readable only by root. Restart the service after changing its secrets.

## Private translation memory

To keep successful translations consistent across process restarts, give the server a dedicated private state directory outside the repository and static assets:

~~~ini
[Service]
StateDirectory=nglui
StateDirectoryMode=0700
~~~

systemd supplies STATE_DIRECTORY. For other launchers set NGLUI_STATE_DIR to a dedicated private path owned by the service user. Nothing is written if no directory is configured. Do not publish the SQLite file or copy it to a different deployment.

In the standalone service, a successful AI translation is reused for an identical input, direction, model, grammar edition and client IP for seven days while it remains in the bounded cache. It is not visible to clients from a different IP, is not used to bypass access control or the IP limit, and is not reused as a reverse translation. Lookups use opaque keys, and only the translated output is retained, not the raw request or its analysis. Translated text may itself contain names or other details. Failed and rule-based results are not cached.

The private term table accepts only attested English dictionary words paired with a validated, actually emitted RC-1 compound. Neither visitor phrases nor model-written descriptions become glossary entries. The table uses the first accepted pair for a word or surface and supplies it to later translations in either direction for the same client. The table and result cache are bounded and expired rows are removed on use. They are a consistency aid, not a public dictionary or a history feed.
