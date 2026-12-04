import fs from "fs";
import path from "path";

const serviceAccountPath = path.resolve(
  __dirname,
  "../secrets/mountain-hut-group-10-firebase.json",
);
const hasFirebaseCredentials = fs.existsSync(serviceAccountPath);

describe("Firebase Admin SDK", () => {
  const testIfCredentials = hasFirebaseCredentials ? it : it.skip;

  testIfCredentials(
    "generates a custom token when Firebase credentials are configured",
    async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { adminAuth } = require("../config/firebaseAdmin");
      const customToken = await adminAuth.createCustomToken("test-connection");

      expect(typeof customToken).toBe("string");
      expect(customToken.length).toBeGreaterThan(0);
    },
  );
});
