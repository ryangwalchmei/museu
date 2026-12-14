import dotenv from "dotenv";
import type { Config } from "jest";

dotenv.config({ path: ".env.development" });

const config: Config = {
  testEnvironment: "node",

  // Integration suites share a database and must run one at a time.
  maxWorkers: 1,
  workerIdleMemoryLimit: "512MB",

  moduleDirectories: ["node_modules", "<rootDir>"],

  testTimeout: 60000,

  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: "tsconfig.jest.json",
      },
    ],
  },

  extensionsToTreatAsEsm: [".ts", ".tsx"],

  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
};

export default config;
