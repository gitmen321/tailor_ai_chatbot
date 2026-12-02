import { getSupabase } from "../infrastructure/supabaseClient.ts";
import {
  type AccountProfileInput,
  getOrCreateAccountProfile,
  updateAccountProfile,
} from "../repositories/profileRepository.ts";

export const getProfileUseCase = (userId: string) =>
  getOrCreateAccountProfile(getSupabase(), userId);

export const updateProfileUseCase = (
  userId: string,
  profile: AccountProfileInput,
) => updateAccountProfile(getSupabase(), userId, profile);
