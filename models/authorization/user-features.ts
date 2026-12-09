const availableFeatures = new Set([
  "dev",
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

  "create:categories",
  "read:categories",
  "read:categories:public",
  "update:categories",
  "remove:categories",

  "create:locations",
  "read:locations",
  "update:locations",
  "delete:locations",

  "create:agents",
  "read:agents",
  "read:agents:public",
  "update:agents",
  "delete:agents",

  "create:materials",
  "read:materials",
  "read:materials:public",
  "update:materials",
  "delete:materials",

  "create:media",
  "read:media",
  "read:media:public",
  "update:media",
  "delete:media",

  "create:documents",
  "read:documents",
  "read:documents:public",
  "update:documents",
  "delete:documents",

  "create:collection_items",
  "read:collection_items",
  "read:collection_items:public",
  "update:collection_items",
  "delete:collection_items",

  "read:audit_events",

  "create:entry_items",
  "read:entry_items",
  "update:entry_items",
  "resolve:entry_items",
  "void:entry_items",
  "supersede:entry_items",
  "close:entry_records",
  "approve:acquisitions",
  "create:item_movements",
  "read:item_movements",
  "void:item_movements",
  "supersede:item_movements",

  "create:acquisition_items",
  "read:acquisition_items",
  "update:acquisition_items",
  "void:acquisition_items",

  "create:loans",
  "read:loans",
  "update:loans",
  "cancel:loans",

  "create:exhibitions",
  "read:exhibitions",
  "read:exhibitions:public",
  "update:exhibitions",
  "schedule:exhibitions",
  "cancel:exhibitions",
  "delete:exhibitions",

  "create:acquisitions",
  "read:acquisitions",
  "update:acquisitions",
  "cancel:acquisitions",

  "create:entry_records",
  "read:entry_records",
  "update:entry_records",
  "receive:entry_records",
  "cancel:entry_records",

  "create:item_documents",
  "read:item_documents",
  "read:item_documents:public",
  "update:item_documents",
  "delete:item_documents",
  "create:item_media",
  "read:item_media",
  "read:item_media:public",
  "update:item_media",
  "delete:item_media",
  "create:item_agent_roles",
  "read:item_agent_roles",
  "update:item_agent_roles",
  "delete:item_agent_roles",
  "create:item_identifiers",
  "read:item_identifiers",
  "update:item_identifiers",
  "delete:item_identifiers",
]);

export default Object.freeze(availableFeatures);
