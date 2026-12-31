import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isEmailAllowed } from "@/lib/services/user-service";
import { AuthError } from "@/lib/constants/auth";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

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
    maxAge: SESSION_MAX_AGE,
    updateAge: 24 * 60 * 60,   // Update session every 24 hours
  },
  callbacks: {
    async jwt({ token, account }) {
      if (account) token.signedInAt = Date.now();
      if (
        typeof token.signedInAt !== "number" ||
        token.signedInAt > Date.now() ||
        Date.now() - token.signedInAt >= SESSION_MAX_AGE * 1000
      ) return null;
      return token;
    },
    async signIn({ user, account, profile }) {
      if (
        account?.provider !== "google" ||
        profile?.email_verified !== true ||
        !profile.email ||
        profile.email.toLowerCase() !== user.email?.toLowerCase()
      ) {
        console.warn("Sign-in denied: Google email is not verified");
        return `/auth/error?error=${AuthError.ACCESS_DENIED}`;
      }
      // Check if user's email is in the allowlist
      if (!user.email) {
        console.warn("⚠️  Sign-in denied: No email provided");
        // Redirect to error page instead of returning false to avoid verbose error logging
        return `/auth/error?error=${AuthError.CONFIGURATION}`;
      }

      const allowed = await isEmailAllowed(user.email);

      if (!allowed) {
        console.warn(`⚠️  Sign-in denied: ${user.email} not in allowlist`);
        // Redirect to error page instead of returning false to avoid verbose error logging
        return `/auth/error?error=${AuthError.ACCESS_DENIED}`;
      }

      console.log(`✓ Sign-in allowed: ${user.email}`);
      return true;
    },
  },
});
