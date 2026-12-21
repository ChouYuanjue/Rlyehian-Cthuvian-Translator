# Deploy Nglui on a server

Run `npm start` with Node.js 22+. The standalone app uses the same grammar and translation handler as the Netlify version, without requiring the Netlify CLI, a database, or Node dependencies. It does not read the Netlify-hosted learned-term registry.

The service binds to `127.0.0.1:18469` by default. Put it behind an HTTPS reverse proxy such as Cloudflare Tunnel; set `SITE_ORIGIN` to the exact public URL origin, without a trailing slash. `GET /healthz` checks the local process; it does not contact the model.

The TLS proxy must replace the incoming X-Forwarded-Proto header with its verified request scheme. For the configured HTTPS hostname, a plain HTTP page request redirects to HTTPS and an HTTP request with credentials or a body is refused. The loopback health check stays on HTTP.

The homepage and both rule-based translation directions work without any credentials. To allow owner-only model assistance, set these in your service's private environment file:

~~~dotenv
LLM_API_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-v4-flash
LLM_API_KEY=
LLM_GATE_TOKEN=
~~~

Use your provider key in `LLM_API_KEY`. For `LLM_GATE_TOKEN`, choose a different random value of at least 16 characters. Enter only the access code into the web form after selecting **Use AI**; the API key stays on the server. The access code stays in the open page rather than browser storage. The model route is capped at two concurrent requests and 24 starts per rolling 15 minutes. With no API key, the service never makes a model call.

On a systemd host, use a dedicated unprivileged service identity and an `EnvironmentFile` readable only by root. Restart the service after changing its secrets.
