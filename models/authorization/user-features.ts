const availableFeatures = new Set([
  // USER
  "create:user",
  "read:user",
  "read:user:others",
  "update:user",
  "update:user:others",
  "read:user:self",

  // ACTIVATION_TOKEN
  "read:activation_token",

  // SESSION
  "create:session",
  "read:session",

  //ADM
  "read:status:all",
  "read:migrations",
  "create:migrations",

  "create:collections",
  "read:collections",
  "update:collections",
  "remove:collections",
]);

export default Object.freeze(availableFeatures);
