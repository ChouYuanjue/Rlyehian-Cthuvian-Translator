# Deploy Nglui on a server

Run `npm start` with Node.js 22+. The standalone app uses the same grammar and translation handler as the Netlify version, without requiring the Netlify CLI, a database, or Node dependencies. It does not read the Netlify-hosted learned-term registry.

The service binds to `127.0.0.1:18469` by default. Put it behind an HTTPS reverse proxy such as Cloudflare Tunnel; set `SITE_ORIGIN` to the exact public URL origin, without a trailing slash. `GET /healthz` checks the local process; it does not contact the model.

The TLS proxy must replace the incoming X-Forwarded-Proto header with its verified request scheme. For the configured HTTPS hostname, a plain HTTP page request redirects to HTTPS and an HTTP request with credentials or a body is refused. The loopback health check stays on HTTP.

The homepage and both rule-based translation directions work without any credentials. To offer anonymous model assistance on an HTTPS deployment, set these in the private service environment:

~~~dotenv
LLM_API_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-v4-flash
LLM_API_KEY=
NGLUI_PUBLIC_AI=true
~~~

Keep the provider key on the server. Visitors do not need an access code in public mode. The trusted Cloudflare tunnel must provide its own CF-Connecting-IP header; ordinary forwarding headers are ignored. Caps are two concurrent calls, 12 starts per rolling 15 minutes, 60 starts per UTC day, and six per visitor per hour. When limited, translation returns the rule-based result. Set systemd StateDirectory or NGLUI_STATE_DIR to persist the quota ledger. For a private deployment, omit NGLUI_PUBLIC_AI and use a separate LLM_GATE_TOKEN with at least 16 characters.

On a systemd host, use a dedicated unprivileged service identity and an `EnvironmentFile` readable only by root. Restart the service after changing its secrets.
