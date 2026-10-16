/** Legacy schema keeps a non-null talent_id; these are local keys, not provider identities. */
export function isLocalProfileId(id: string | null | undefined): boolean {
  return !id || /^(wallet|local|manual)_/i.test(id);
}

export function validNewPassword(password: unknown): password is string {
  return typeof password === "string" && password.length >= 12 &&
    new TextEncoder().encode(password).length <= 72;
}

export function canRemoveLogin(method: "wallet" | "email", user: {
  walletAddress: string | null; email: string | null; password: string | null; emailVerified: boolean;
}): boolean {
  return method === "wallet" ? !!(user.email && user.password && user.emailVerified) : !!user.walletAddress;
}

type GithubIdentity = {
  talentId: string; githubHandle?: string | null; settings?: Record<string, unknown> | null;
};

/**
 * Imported provider profiles keep their existing attribution unless explicitly overridden.
 * Local/member-declared identities require an exact, independently verified connection.
 */
export function githubSignalsAllowed(builder: GithubIdentity): boolean {
  return !!builder.githubHandle && githubCredentialsAllowed(builder);
}

export function githubCredentialsAllowed(builder: GithubIdentity): boolean {
  const connection = (builder.settings?.connections as Record<string, { status: string; identity?: string | null }> | undefined)?.github;
  if (!connection) return !isLocalProfileId(builder.talentId);
  return connection.status === "connected" && !!builder.githubHandle &&
    connection.identity?.toLowerCase() === builder.githubHandle.toLowerCase();
}

export function withoutGithubCredentials(input: Record<string, unknown> | null | undefined): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input ?? {}).filter(([key]) => !key.startsWith("github")));
}
