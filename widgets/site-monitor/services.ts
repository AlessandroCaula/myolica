// Services whose status page is made with Atlassian Statuspage: each one answers /api/v2/status.json (under 1 KB)
// with the service's own summary. Checked 2026-11-11; Slack, Zoom, Notion, GitLab, Linear and Dropbox use other
// status pages, so they aren't here. A new one is one line, once its /api/v2/status.json answers.

export const SERVICES = {
  GitHub: "www.githubstatus.com",
  Cloudflare: "www.cloudflarestatus.com",
  Discord: "discordstatus.com",
  OpenAI: "status.openai.com",
  Claude: "status.claude.com",
  Atlassian: "status.atlassian.com",
  Reddit: "www.redditstatus.com",
  npm: "status.npmjs.org",
  Vercel: "www.vercel-status.com",
  DigitalOcean: "status.digitalocean.com",
  Netlify: "www.netlifystatus.com",
  Figma: "status.figma.com",
} as const;

export type ServiceName = keyof typeof SERVICES;

export const SERVICE_NAMES = Object.keys(SERVICES) as ServiceName[];

export const isService = (name: string): name is ServiceName => Object.hasOwn(SERVICES, name);
