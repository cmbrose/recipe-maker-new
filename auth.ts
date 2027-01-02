import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isEmailAllowed } from "@/lib/services/user-service";
import { AuthError } from "@/lib/constants/auth";
import { isSessionCurrent, SESSION_MAX_AGE_SECONDS } from "@/lib/security/session-policy";

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  pages: {
    signIn: "/",
    error: "/auth/error",
  },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: 24 * 60 * 60,   // Update session every 24 hours
  },
  callbacks: {
    async jwt({ token, account }) {
      if (account) token.signedInAt = Date.now();
      if (!isSessionCurrent(token.signedInAt)) return null;
      return token;
    },
    async signIn({ user, account, profile }) {
      if (!user.email) {
        console.warn("⚠️  Sign-in denied: No email provided");
        return `/auth/error?error=${AuthError.CONFIGURATION}`;
      }
      if (
        account?.provider !== "google" ||
        profile?.email_verified !== true ||
        !profile.email ||
        profile.email.toLowerCase() !== user.email.toLowerCase()
      ) {
        console.warn("Sign-in denied: Google email is not verified");
        return `/auth/error?error=${AuthError.ACCESS_DENIED}`;
      }
      const allowed = await isEmailAllowed(user.email);

      if (!allowed) {
        console.warn(`⚠️  Sign-in denied: ${user.email} not in allowlist`);
        // Redirect to error page instead of returning false to avoid verbose error logging
        return `/auth/error?error=${AuthError.ACCESS_DENIED}`;
      }

      // eslint-disable-next-line no-console -- retain the successful sign-in audit log
      console.log(`✓ Sign-in allowed: ${user.email}`);
      return true;
    },
  },
});
