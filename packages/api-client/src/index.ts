import { healthResponseSchema } from "@crms/contracts";

export async function getApiHealth(baseUrl: string) {
  const response = await fetch(new URL("/health", baseUrl));

  if (!response.ok) {
    throw new Error("API health check failed with status " + response.status);
  }

  return healthResponseSchema.parse(await response.json());
}
