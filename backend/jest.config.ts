import type { Config } from "jest";

// Transform dependencies used by authentication and HTML sanitization
const transformedDependencies = [
  "jose",
  "jwks-rsa",
  "firebase-admin",
  "sanitize-html",
  "htmlparser2",
  "domhandler",
  "domutils",
  "dom-serializer",
  "domelementtype",
  "entities",
];

const config: Config = {
  verbose: true,
  testEnvironment: "node",
  testMatch: ["**/?(*.)+(test).[jt]s?(x)"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  transform: {
    "^.+\\.[tj]sx?$": ["babel-jest", { configFile: "./babel.config.js" }],
  },
  transformIgnorePatterns: [
    `/node_modules/(?!(${transformedDependencies.join("|")})/)`,
  ],
};

export default config;
