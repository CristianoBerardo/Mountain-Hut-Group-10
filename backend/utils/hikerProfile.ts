export const TEMP_UID_PREFIX = "temp-";
export const TEMP_EMAIL_DOMAIN = "@temporary.local";

/** Build the synthetic Firebase UID and placeholder email for a temporary hiker. */
export function buildTemporaryHikerIdentifiers(tempId: string): {
  firebaseUid: string;
  placeholderEmail: string;
} {
  return {
    firebaseUid: `${TEMP_UID_PREFIX}${tempId}`,
    placeholderEmail: `${TEMP_UID_PREFIX}${tempId}${TEMP_EMAIL_DOMAIN}`,
  };
}

/** Return true if the user profile is a temporary non-login hiker placeholder. */
export function isTemporaryHiker(user: {
  firebase_uid: string;
  email: string;
}): boolean {
  return (
    user.firebase_uid.startsWith(TEMP_UID_PREFIX) ||
    user.email.endsWith(TEMP_EMAIL_DOMAIN)
  );
}
