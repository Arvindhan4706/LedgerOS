import { getAuthContext } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return jsonError("Unauthorized", 401);
  }

  return jsonOk({
    user: {
      id: ctx.user.id,
      email: ctx.user.email,
      fullName: ctx.user.fullName,
      role: ctx.user.role,
      clientId: ctx.user.clientId,
      themePreference: ctx.user.themePreference,
      aiEnabled: ctx.user.aiEnabled,
      onboardingCompletedAt: ctx.user.onboardingCompletedAt,
    },
    activeBusiness: ctx.activeBusiness,
    clientRecord: ctx.clientRecord,
  });
}
