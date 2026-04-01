const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// Force all expo-crypto imports to resolve from the root-level package
// instead of expo-auth-session's nested copy, which requires native
// modules not available in Expo Go.
config.resolver.extraNodeModules = {
  "expo-crypto": path.resolve(__dirname, "node_modules/expo-crypto"),
};

module.exports = config;
