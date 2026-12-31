import { auth } from "@/auth";
import { errorResponse } from "./api-response";
import { isEmailAllowed } from "@/lib/services/user-service";

/**
 * Requires authentication for the current request.
 * Returns an error response if the user is not authenticated.
 */
export async function requireAuth() {
  const session = await auth();

  if (!session?.user?.email) {
    return errorResponse("Authentication required", "You must be logged in to perform this action", 401);
  }

  if (!await isEmailAllowed(session.user.email)) {
    return errorResponse("Forbidden", "Your account is not permitted to perform this action", 403);
  }

  return null;
}

/**
 * Gets the current session only if its email is still on the allowlist.
 */
export async function getAllowedSession() {
  const session = await auth();
  if (!session?.user?.email || !await isEmailAllowed(session.user.email)) return null;
  return session;
}
