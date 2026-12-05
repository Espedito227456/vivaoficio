export function createAuthRedirectUrl(request: Request, callbackPath: string) {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (process.env.NODE_ENV === "production" && !configuredSiteUrl) {
    throw new Error("Configure NEXT_PUBLIC_SITE_URL before enabling production authentication.");
  }

  const baseUrl = configuredSiteUrl ? new URL(configuredSiteUrl) : new URL(request.url);
  if (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:") {
    throw new Error("Production authentication redirects require HTTPS.");
  }

  return new URL(callbackPath, baseUrl.origin);
}
