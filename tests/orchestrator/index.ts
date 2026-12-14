import userInvitations from "./domains/user-invitations.orchestrator";
import roles from "./domains/roles.orchestrator";
import loanItems from "./domains/loan-items.orchestrator";
import loans from "./domains/loans.orchestrator";
import exhibitions from "./domains/exhibitions.orchestrator";
import itemDocuments from "./domains/item-documents.orchestrator";
import itemMedia from "./domains/item-media.orchestrator";
import itemAgentRoles from "./domains/item-agent-roles.orchestrator";
import itemMovements from "./domains/item-movements.orchestrator";
import acquisitionItems from "./domains/acquisition-items.orchestrator";
import acquisitions from "./domains/acquisitions.orchestrator";
import entryItems from "./domains/entry-items.orchestrator";
import entryRecords from "tests/orchestrator/domains/entry-records.orchestrator";
import auditEvents from "tests/orchestrator/domains/audit-events.orchestrator";
import itemIdentifiers from "tests/orchestrator/domains/item-identifiers.orchestrator";
import collectionItems from "tests/orchestrator/domains/collection-items.orchestrator";
import auth from "tests/orchestrator/auth.orchestrator";
import agents from "tests/orchestrator/domains/agent.orchestrator";
import categories from "tests/orchestrator/domains/categories.orchestrator";
import collections from "tests/orchestrator/domains/collections.orchestrator";
import locations from "tests/orchestrator/domains/locations.orchestrator";
import materials from "tests/orchestrator/domains/materials.orchestrator";
import documents from "tests/orchestrator/domains/documents.orchestrator";
import media from "tests/orchestrator/domains/media.orchestrator";
import users from "tests/orchestrator/domains/users.orchestrator";
import email from "tests/orchestrator/email.orchestrator";
import infra from "tests/orchestrator/infra.orchestrator";
import utils from "tests/orchestrator/utils.orchestrator";

const orchestrator = {
  ...userInvitations,
  ...roles,
  ...loanItems,
  ...loans,
  ...exhibitions,
  ...itemDocuments,
  ...acquisitionItems,
  ...itemMovements,
  ...acquisitions,
  ...entryRecords,
  ...entryItems,
  ...auditEvents,
  ...infra,
  ...utils,
  ...users,
  ...auth,
  ...email,
  ...collections,
  ...categories,
  ...locations,
  ...agents,
  ...materials,
  ...media,
  ...documents,
  ...collectionItems,
  ...itemIdentifiers,
  ...itemAgentRoles,
  ...itemMedia,
};

export default orchestrator;
