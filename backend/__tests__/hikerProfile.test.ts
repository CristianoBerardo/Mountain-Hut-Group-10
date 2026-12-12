import {
  buildTemporaryHikerIdentifiers,
  isTemporaryHiker,
  TEMP_EMAIL_DOMAIN,
  TEMP_UID_PREFIX,
} from "../utils/hikerProfile";

describe("hikerProfile utilities", () => {
  it("builds temporary UID and placeholder email using shared conventions", () => {
    const ids = buildTemporaryHikerIdentifiers("abc-123");

    expect(ids.firebaseUid).toBe(`${TEMP_UID_PREFIX}abc-123`);
    expect(ids.placeholderEmail).toBe(
      `${TEMP_UID_PREFIX}abc-123${TEMP_EMAIL_DOMAIN}`,
    );
  });

  it("returns true when firebase_uid starts with temp- prefix", () => {
    expect(
      isTemporaryHiker({
        firebase_uid: "temp-xyz",
        email: "walkin@example.com",
      }),
    ).toBe(true);
  });

  it("returns true when email ends with @temporary.local", () => {
    expect(
      isTemporaryHiker({
        firebase_uid: "fb-123",
        email: "walkin@temporary.local",
      }),
    ).toBe(true);
  });

  it("returns false for regular registered hikers", () => {
    expect(
      isTemporaryHiker({
        firebase_uid: "fb-123",
        email: "mario.rossi@example.com",
      }),
    ).toBe(false);
  });
});
