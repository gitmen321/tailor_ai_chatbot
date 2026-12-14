import { getSupabase } from "../infrastructure/supabaseClient.ts";
import {
  type AccountProfileInput,
  getOrCreateAccountProfile,
  updateAccountProfile,
} from "../repositories/profileRepository.ts";
import { queueMachineDiscovery } from "../machineKnowledge.ts";

export const getProfileUseCase = (userId: string) =>
  getOrCreateAccountProfile(getSupabase(), userId);

export const updateProfileUseCase = async (
  userId: string,
  profile: AccountProfileInput,
) => {
  const saved = await updateAccountProfile(getSupabase(), userId, profile);
  await queueMachineDiscovery(saved).catch((error) => {
    console.warn(JSON.stringify({ event: "machine_discovery_enqueue_failed",
      errorType: error instanceof Error ? error.name : "unknown" }));
  });
  return saved;
};
