import type { LoanItem } from "models/core/loan-item";
import type { Loan } from "models/core/loan";
import type { Exhibition } from "models/core/exhibition";
import type { ItemDocument } from "models/core/item-document";
import type { ItemMedia } from "models/core/item-media";
import type { ItemAgentRole } from "models/core/item-agent-role";
import type { ItemMovement } from "models/core/item-movement";
import type { AcquisitionItem } from "models/core/acquisition-item";
import type { Acquisition } from "models/core/acquisition";
import type { EntryItem } from "models/core/entry-item";
import type { EntryRecord } from "models/core/entry-record";
import type { AuditEvent } from "models/audit-event";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { AnonymousUser } from "infra/controller/types";
import { InternalServerError, ValidationError } from "infra/errors";
import availableFeatures from "models/authorization/user-features";
import { Agent, CreateAgentInput } from "models/core/agent";
import { Category, CreateCategoryInput } from "models/core/category";
import { Collection, CreateCollectionInput } from "models/core/collection";
import type {
  CreateLocationInput,
  Location as LocationModel,
  LocationTree,
} from "models/core/location";
import { Material } from "models/core/material";
import type { ItemIdentifier } from "models/core/item-identifier";
import type { CollectionItem } from "models/core/collection-item";
import type { Document } from "models/core/document";
import type { Media } from "models/core/media";
import { Migration } from "models/migrator/types";
import {
  CreateUserInput,
  User,
  UserSecureOutputProps,
} from "models/user/types";

export function can(
  user: User | (AnonymousUser & { id?: string }),
  feature: string,
  resource?: any,
) {
  validateUser(user);
  validateFeature(feature);

  if (
    user.features.includes("banned") ||
    ("banned_at" in user && user.banned_at)
  ) {
    return false;
  }

  const [action, entity] = feature.split(":");

  if (!user.features.includes(feature)) {
    return false;
  }

  if (!resource) return true;

  const resourceOwnerId = resource.user_id || resource.owner_id || resource.id;

  if (resourceOwnerId && user.id === resourceOwnerId) {
    return true;
  }

  const othersFeature = `${action}:${entity}:others`;

  if (user.features.includes(othersFeature)) {
    return true;
  }

  return false;
}

function filterInput(
  user: User | AnonymousUser,
  feature: string,
  input: any,
  target?: any,
) {
  validateUser(user);
  validateFeature(feature);
  validateInput(input);

  let filteredInputValues: any = {};
  const cleanedInput: any = {};

  if (
    feature === "create:user" &&
    can(user, feature) &&
    can(user, "assign:roles")
  ) {
    filteredInputValues = {
      email: input?.email,
      role_id: input?.role_id,
      additional_features: input?.additional_features,
      excluded_features: input?.excluded_features,
    };
  }

  if (feature === "update:user" && can(user, feature, target)) {
    const userInput: CreateUserInput = input;
    filteredInputValues = {
      username: userInput?.username,
      email: userInput?.email,
      password: userInput?.password,
      phone: userInput?.phone,
      address: userInput.address,
      avatar_url: userInput?.avatar_url,
    };

    if (can(user, "update:user:others")) {
      filteredInputValues = {
        username: userInput?.username,
        email: userInput?.email,
        password: userInput?.password,
        cpf: userInput?.cpf,
        phone: userInput?.phone,
        address: userInput.address,
        notes: userInput?.notes,
        features: can(user, "dev") ? userInput?.features : undefined,
        avatar_url: userInput?.avatar_url,
      };
    }
  }

  if (feature === "assign:roles" && can(user, feature)) {
    filteredInputValues = {
      role_id: input?.role_id,
      additional_features: input?.additional_features,
      excluded_features: input?.excluded_features,
    };
  }

  if (
    ["create:roles", "update:roles"].includes(feature) &&
    can(user, feature)
  ) {
    filteredInputValues = {
      name: input?.name,
      description: input?.description,
      features: input?.features,
    };
  }

  if (feature === "create:collections" && can(user, feature, target)) {
    const collectionsInput: CreateCollectionInput = input;

    filteredInputValues = {
      name: collectionsInput.name,
      description: collectionsInput?.description,
      is_active: collectionsInput?.is_active,
    };
  }

  if (feature === "update:collections" && can(user, feature, target)) {
    const collectionsInput: CreateCollectionInput = input;

    filteredInputValues = {
      name: collectionsInput.name,
      description: collectionsInput?.description,
      is_active: collectionsInput?.is_active,
    };
  }

  if (feature === "create:categories" && can(user, feature, target)) {
    const categoryInput: CreateCategoryInput = input;

    filteredInputValues = {
      parent_id: categoryInput.parent_id,
      code: categoryInput.code,
      name: categoryInput.name,
      description: categoryInput?.description,
      is_active: categoryInput?.is_active,
    };
  }

  if (feature === "update:categories") {
    const categoryInput: Partial<CreateCategoryInput> = input;
    return {
      parent_id: categoryInput.parent_id,
      code: categoryInput.code,
      name: categoryInput.name,
      description: categoryInput.description,
      is_active: categoryInput.is_active,
    };
  }

  if (feature === "create:locations" || feature === "update:locations") {
    const locationInput: Partial<CreateLocationInput> = input;
    return {
      parent_id: locationInput.parent_id,
      code: locationInput.code,
      name: locationInput.name,
      location_type: locationInput.location_type,
      description: locationInput.description,
      address: locationInput.address,
      access_notes: locationInput.access_notes,
      is_active: locationInput.is_active,
    };
  }

  if (feature === "create:agents" || feature === "update:agents") {
    const agentInput: Partial<CreateAgentInput> = input;
    return {
      agent_type: agentInput.agent_type,
      name: agentInput.name,
      alternative_names: agentInput.alternative_names,
      biography: agentInput.biography,
      start_year: agentInput.start_year,
      end_year: agentInput.end_year,
      date_description: agentInput.date_description,
      email: agentInput.email,
      phone: agentInput.phone,
      address: agentInput.address,
      website_url: agentInput.website_url,
      internal_notes: agentInput.internal_notes,
      is_active: agentInput.is_active,
    };
  }

  if (
    (feature === "create:materials" || feature === "update:materials") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      name: input.name,
      description: input.description,
      reference_uri: input.reference_uri,
      is_active: input.is_active,
    };
  }

  if (
    ["create:item_movements", "supersede:item_movements"].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:item_movements"
        ? { item_id: input.item_id }
        : {}),
      to_location_id: input.to_location_id,
      moved_at: input.moved_at,
      reason: input.reason,
      performed_by_agent_id: input.performed_by_agent_id,
      document_id: input.document_id,
      notes: input.notes,
    };
  }

  if (
    ["create:acquisition_items", "update:acquisition_items"].includes(
      feature,
    ) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:acquisition_items"
        ? { acquisition_id: input.acquisition_id, item_id: input.item_id }
        : {}),
      entry_item_id: input.entry_item_id,
      accessioned_on: input.accessioned_on,
      notes: input.notes,
    };
  }

  if (
    [
      "create:entry_items",
      "supersede:entry_items",
      "update:entry_items",
    ].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature !== "update:entry_items"
        ? { entry_id: input.entry_id, item_id: input.item_id }
        : {}),
      condition_on_arrival: input.condition_on_arrival,
      completeness_notes: input.completeness_notes,
      notes: input.notes,
    };
  }
  if (feature === "resolve:entry_items" && can(user, feature, target)) {
    filteredInputValues = {
      outcome: input.outcome,
      resolved_at: input.resolved_at,
      resolution_document_id: input.resolution_document_id,
    };
  }

  if (
    ["create:loan_items", "update:loan_items"].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:loan_items"
        ? { loan_id: input.loan_id, item_id: input.item_id }
        : {}),
      agreed_value: input.agreed_value,
      currency: input.currency,
      special_conditions: input.special_conditions,
    };
  }

  if (
    ["create:loans", "update:loans"].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      direction: input.direction,
      counterparty_agent_id: input.counterparty_agent_id,
      contact_agent_id: input.contact_agent_id,
      purpose: input.purpose,
      starts_on: input.starts_on,
      due_on: input.due_on,
      agreement_document_id: input.agreement_document_id,
      insurance_document_id: input.insurance_document_id,
      exhibition_id: input.exhibition_id,
      terms: input.terms,
      notes: input.notes,
    };
  }

  if (
    ["create:exhibitions", "update:exhibitions"].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      title: input.title,
      exhibition_type: input.exhibition_type,
      description: input.description,
      organizer_agent_id: input.organizer_agent_id,
      curator_agent_id: input.curator_agent_id,
      location_id: input.location_id,
      starts_on: input.starts_on,
      ends_on: input.ends_on,
      is_public: input.is_public,
      internal_notes: input.internal_notes,
    };
  }

  if (
    ["create:acquisitions", "update:acquisitions"].includes(feature) &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:acquisitions" &&
      can(user, "create:acquisition_items") &&
      input.items !== undefined
        ? { items: input.items }
        : {}),
      method: input.method,
      source_agent_id: input.source_agent_id,
      acquisition_date: input.acquisition_date,
      date_description: input.date_description,
      title_document_id: input.title_document_id,
      total_amount: input.total_amount,
      currency: input.currency,
      restrictions: input.restrictions,
      notes: input.notes,
    };
  }

  if (
    (feature === "create:entry_records" ||
      feature === "update:entry_records") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      title: input.title,
      entry_reason: input.entry_reason,
      depositor_agent_id: input.depositor_agent_id,
      owner_agent_id: input.owner_agent_id,
      expected_return_date: input.expected_return_date,
      terms: input.terms,
      receipt_document_id: input.receipt_document_id,
      notes: input.notes,
    };
  }

  if (
    (feature === "create:item_documents" ||
      feature === "update:item_documents") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:item_documents"
        ? { item_id: input.item_id, document_id: input.document_id }
        : {}),
      relationship_type: input.relationship_type,
      notes: input.notes,
    };
  }

  if (
    (feature === "create:item_media" || feature === "update:item_media") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      ...(feature === "create:item_media"
        ? { item_id: input.item_id, media_asset_id: input.media_asset_id }
        : {}),
      caption: input.caption,
      alt_text: input.alt_text,
      position: input.position,
      is_cover: input.is_cover,
      is_public: input.is_public,
    };
  }

  if (
    (feature === "create:item_agent_roles" ||
      feature === "update:item_agent_roles") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      item_id: input.item_id,
      agent_id: input.agent_id,
      role: input.role,
      attribution_status: input.attribution_status,
      start_year: input.start_year,
      end_year: input.end_year,
      date_description: input.date_description,
      source_document_id: input.source_document_id,
      notes: input.notes,
    };
  }

  if (
    (feature === "create:item_identifiers" ||
      feature === "update:item_identifiers") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      item_id: input.item_id,
      identifier_type: input.identifier_type,
      value: input.value,
      issuer_agent_id: input.issuer_agent_id,
      notes: input.notes,
    };
  }

  if (
    (feature === "create:collection_items" ||
      feature === "update:collection_items") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      title: input.title,
      collection_id: input.collection_id,
      category_id: input.category_id,
      parent_item_id: input.parent_item_id,
      object_name: input.object_name,
      description: input.description,
      historical_context: input.historical_context,
      provenance_summary: input.provenance_summary,
      production_start_year: input.production_start_year,
      production_end_year: input.production_end_year,
      production_date_description: input.production_date_description,
      production_place: input.production_place,
      inscriptions: input.inscriptions,
      cataloguing_status: input.cataloguing_status,
      accession_status: input.accession_status,
      publication_status: input.publication_status,
      is_featured: input.is_featured,
      internal_notes: input.internal_notes,
      is_active: input.is_active,
    };
  }

  if (
    (feature === "create:documents" || feature === "update:documents") &&
    can(user, feature, target)
  ) {
    filteredInputValues = {
      title: input.title,
      document_type: input.document_type,
      reference_number: input.reference_number,
      document_date: input.document_date,
      date_description: input.date_description,
      author_agent_id: input.author_agent_id,
      external_url: input.external_url,
      physical_location_id: input.physical_location_id,
      description: input.description,
      access_level: input.access_level,
    };
  }

  if (feature === "create:media") {
    if (
      input.publication_allowed !== undefined &&
      input.publication_allowed !== "true" &&
      input.publication_allowed !== "false"
    ) {
      throw new ValidationError({
        message: "Permissão de publicação inválida.",
        action: "É necessário informar se a publicação é permitida ou não.",
      });
    }

    return {
      creator_agent_id: input.creator_agent_id,
      captured_at: input.captured_at,
      credit_line: input.credit_line,
      rights_statement: input.rights_statement,
      license_uri: input.license_uri,
      publication_allowed:
        input.publication_allowed === undefined
          ? undefined
          : input.publication_allowed === "true",
    };
  }

  if (feature === "create:media") {
    return {
      creator_agent_id: input.creator_agent_id,
      captured_at: input.captured_at,
      credit_line: input.credit_line,
      rights_statement: input.rights_statement,
      license_uri: input.license_uri,
      publication_allowed: input.publication_allowed,
    };
  }

  if (feature === "read:media" || feature === "read:media:public") {
    return {
      media_type: input.media_type,
      publication_allowed: input.publication_allowed,
      creator_agent_id: input.creator_agent_id,
      search: input.search,
    };
  }

  if (feature === "update:media") {
    return {
      original_filename: input.original_filename,
      creator_agent_id: input.creator_agent_id,
      captured_at: input.captured_at,
      credit_line: input.credit_line,
      rights_statement: input.rights_statement,
      license_uri: input.license_uri,
      publication_allowed: input.publication_allowed,
    };
  }

  for (const key in filteredInputValues) {
    if (filteredInputValues[key] !== undefined) {
      cleanedInput[key] = filteredInputValues[key];
    }
  }

  return cleanedInput;

  function validateInput(input: any) {
    let countInputFields = 0;
    for (const key in input) {
      if (input[key] !== undefined) countInputFields++;
    }

    if (!input || countInputFields === 0) {
      throw new ValidationError({
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
      });
    }
  }
}

function filterOutput(
  user: User | (AnonymousUser & { id?: string }),
  feature: string,
  resource: any,
) {
  validateUser(user);
  validateFeature(feature);
  validateResource(resource);

  if (feature === "create:user") {
    if (!can(user, "create:user") || !can(user, "assign:roles")) return;
    const filterInvitation = (entry: any) => ({
      id: entry.id,
      email: entry.email,
      role_id: entry.role_id,
      additional_features: entry.additional_features,
      excluded_features: entry.excluded_features,
      invited_by: entry.invited_by,
      expires_at: entry.expires_at,
      last_sent_at: entry.last_sent_at,
      accepted_at: entry.accepted_at,
      accepted_user_id: entry.accepted_user_id,
      revoked_at: entry.revoked_at,
      revoked_by: entry.revoked_by,
      created_at: entry.created_at,
    });
    return Array.isArray(resource)
      ? resource.map(filterInvitation)
      : filterInvitation(resource);
  }

  if (feature === "read:invitation_token") {
    if (!can(user, feature)) return;
    return { email: resource.email, expires_at: resource.expires_at };
  }

  if (feature === "accept:invitation_token") {
    if (!can(user, feature)) return;
    return { id: resource.id, username: resource.username };
  }

  if (feature === "assign:roles") {
    if (!can(user, feature)) return;
    return {
      id: resource.id,
      username: resource.username,
      role_id: resource.role_id,
      excluded_features: resource.excluded_features,
      additional_features: resource.additional_features,
      features: resource.features,
      updated_at: resource.updated_at,
    };
  }

  if (["read:roles", "create:roles", "update:roles"].includes(feature)) {
    if (!can(user, feature)) return;
    const filterRole = (entry: any) => ({
      id: entry.id,
      code: entry.code,
      name: entry.name,
      description: entry.description,
      features: entry.features,
      is_system: entry.is_system,
      created_at: entry.created_at,
      updated_at: entry.updated_at,
    });
    return Array.isArray(resource)
      ? resource.map(filterRole)
      : filterRole(resource);
  }

  if (feature === "read:user:others") {
    if (!can(user, "read:user") || !can(user, feature)) return;
    return resource.map((entry: User) => ({
      id: entry.id,
      username: entry.username,
      email: entry.email,
      phone: entry.phone,
      avatar_url: entry.avatar_url,
      features: entry.features,
      banned_at: entry.banned_at,
      deactivated_at: entry.deactivated_at,
      created_at: entry.created_at,
      updated_at: entry.updated_at,
    }));
  }

  if (feature == "read:user") {
    const user: UserSecureOutputProps = resource;
    return {
      id: user.id,
      username: user.username,
      features: user.features,
      created_at: user.created_at,
      updated_at: user.updated_at,
      address: user.address,
      notes: user.notes,
      phone: user.phone,
      avatar_url: user.avatar_url,
      password_changed_at: user.password_changed_at,
    };
  }

  if (feature == "read:user:self") {
    if (user.id === resource.id) {
      return {
        id: resource.id,
        username: resource.username,
        features: resource.features,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        address: resource.address,
        avatar_url: resource.avatar_url,
        notes: resource.notes,
        password_changed_at: resource.password_changed_at,
        phone: resource.phone,
      };
    }
  }

  if (feature === "ban:user" || feature === "unban:user") {
    if (can(user, feature)) {
      return {
        id: resource.id,
        username: resource.username,
        features: resource.features,
        banned_at: resource.banned_at,
        banned_by: resource.banned_by,
        banned_reason: resource.banned_reason,
        updated_at: resource.updated_at,
      };
    }
  }

  if (feature == "read:status:all") {
    const values = {
      updated_at: resource.updated_at,
      status: resource.status,
      dependencies: Object.fromEntries(
        Object.entries(resource.dependencies).map(([name, dependency]) => {
          const item = dependency as Record<string, unknown>;
          return [
            name,
            {
              status: item.status,
              response_time_ms: item.response_time_ms,
              ...(name === "database" && {
                max_connections: item.max_connections,
                opened_connections: item.opened_connections,
              }),
              ...(can(user, feature) && {
                version: item.version,
                protocol: item.protocol,
                region: item.region,
              }),
            },
          ];
        }),
      ),
    };

    return values;
  }

  if (feature == "read:session") {
    if (user.id === resource.user_id) {
      return {
        id: resource.id,
        token: resource.token,
        user_id: resource.user_id,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        expires_at: resource.expires_at,
      };
    }
  }

  if (feature === "read:activation_token") {
    return {
      id: resource.id,
      use_at: resource.use_at,
      user_id: resource.user_id,
      expires_at: resource.expires_at,
      created_at: resource.created_at,
      updated_at: resource.updated_at,
    };
  }

  if (feature === "read:migrations") {
    return resource.map((migration: Migration) => {
      return {
        path: migration.path,
        name: migration.name,
        timestamp: migration.timestamp,
      };
    }) as Migration[];
  }

  if (feature === "read:collections") {
    function serialize(collection: Collection) {
      return {
        id: collection.id,
        name: collection.name,
        description: collection.description,
        is_active: collection.is_active,
        created_at: collection.created_at,
        updated_at: collection.updated_at,
        deleted_at: collection.deleted_at,
        deleted_by: collection.deleted_by,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serialize);
    }

    return serialize(resource);
  }

  if (feature === "read:categories:public") {
    const serialize = (category: Category) => ({
      id: category.id,
      parent_id: category.parent_id,
      code: category.code,
      name: category.name,
      description: category.description,
      is_active: category.is_active,
      created_at: category.created_at,
      updated_at: category.updated_at,
    });

    return Array.isArray(resource)
      ? resource.map(serialize)
      : serialize(resource);
  }

  if (feature === "read:categories") {
    const serialize = (category: Category) => ({
      id: category.id,
      parent_id: category.parent_id,
      code: category.code,
      name: category.name,
      description: category.description,
      is_active: category.is_active,
      created_at: category.created_at,
      updated_at: category.updated_at,
      deleted_at: category.deleted_at,
      deleted_by: category.deleted_by,
    });

    return Array.isArray(resource)
      ? resource.map(serialize)
      : serialize(resource);
  }

  if (
    feature === "read:categories" ||
    feature === "create:categories" ||
    feature === "update:categories"
  ) {
    const serialize = (category: Category) => ({
      id: category.id,
      parent_id: category.parent_id,
      code: category.code,
      name: category.name,
      description: category.description,
      is_active: category.is_active,
      created_at: category.created_at,
      updated_at: category.updated_at,
      deleted_at: category.deleted_at,
      deleted_by: category.deleted_by,
    });

    return Array.isArray(resource)
      ? resource.map(serialize)
      : serialize(resource);
  }

  if (
    feature === "create:locations" ||
    feature === "read:locations" ||
    feature === "update:locations"
  ) {
    function serializeLocation(
      resource: LocationModel | LocationTree,
    ): LocationModel & { children?: LocationTree[] } {
      const output: LocationModel = {
        id: resource.id,
        parent_id: resource.parent_id,
        code: resource.code,
        name: resource.name,
        location_type: resource.location_type,
        description: resource.description,
        address: resource.address,
        access_notes: resource.access_notes,
        is_active: resource.is_active,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };

      if ("children" in resource) {
        return {
          ...output,
          children: resource.children.map((child): LocationTree => ({
            ...serializeLocation(child),
            children: serializeChildren(child.children),
          })),
        };
      }

      return output;
    }

    function serializeChildren(children: LocationTree[]): LocationTree[] {
      return children.map((child) => ({
        ...serializeLocationFields(child),
        children: serializeChildren(child.children),
      }));
    }

    function serializeLocationFields(resource: LocationModel): LocationModel {
      return {
        id: resource.id,
        parent_id: resource.parent_id,
        code: resource.code,
        name: resource.name,
        location_type: resource.location_type,
        description: resource.description,
        address: resource.address,
        access_notes: resource.access_notes,
        is_active: resource.is_active,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeLocation);
    }

    return serializeLocation(resource);
  }

  if (
    feature === "create:agents" ||
    feature === "read:agents" ||
    feature === "update:agents"
  ) {
    function serializeAgent(resource: Agent): Agent {
      return {
        id: resource.id,
        agent_type: resource.agent_type,
        name: resource.name,
        alternative_names: resource.alternative_names,
        biography: resource.biography,
        start_year: resource.start_year,
        end_year: resource.end_year,
        date_description: resource.date_description,
        email: resource.email,
        phone: resource.phone,
        address: resource.address,
        website_url: resource.website_url,
        internal_notes: resource.internal_notes,
        is_active: resource.is_active,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeAgent);
    }

    return serializeAgent(resource);
  }

  if (
    feature === "create:materials" ||
    feature === "read:materials" ||
    feature === "update:materials"
  ) {
    function serializeMaterial(resource: Material) {
      return {
        id: resource.id,
        name: resource.name,
        description: resource.description,
        reference_uri: resource.reference_uri,
        is_active: resource.is_active,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeMaterial);
    }

    return serializeMaterial(resource);
  }

  if (feature === "read:materials:public") {
    function serializeMaterial(resource: Material) {
      return {
        id: resource.id,
        name: resource.name,
        description: resource.description,
        reference_uri: resource.reference_uri,
        is_active: resource.is_active,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeMaterial);
    }

    return serializeMaterial(resource);
  }

  if (
    [
      "create:item_movements",
      "read:item_movements",
      "void:item_movements",
      "supersede:item_movements",
    ].includes(feature)
  ) {
    function serializeItemMovement(item: ItemMovement) {
      return {
        id: item.id,
        item_id: item.item_id,
        sequence_number: item.sequence_number,
        from_location_id: item.from_location_id,
        to_location_id: item.to_location_id,
        moved_at: item.moved_at,
        reason: item.reason,
        authorized_by: item.authorized_by,
        performed_by_agent_id: item.performed_by_agent_id,
        document_id: item.document_id,
        notes: item.notes,
        created_by: item.created_by,
        updated_by: item.updated_by,
        created_at: item.created_at,
        updated_at: item.updated_at,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeItemMovement)
      : serializeItemMovement(resource);
  }

  if (
    [
      "create:acquisition_items",
      "read:acquisition_items",
      "update:acquisition_items",
      "void:acquisition_items",
    ].includes(feature)
  ) {
    function serializeAcquisitionItem(item: AcquisitionItem) {
      return {
        id: item.id,
        acquisition_id: item.acquisition_id,
        item_id: item.item_id,
        entry_item_id: item.entry_item_id,
        accessioned_on: item.accessioned_on,
        notes: item.notes,
        created_by: item.created_by,
        updated_by: item.updated_by,
        created_at: item.created_at,
        updated_at: item.updated_at,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeAcquisitionItem)
      : serializeAcquisitionItem(resource);
  }

  if (
    [
      "create:entry_items",
      "read:entry_items",
      "update:entry_items",
      "resolve:entry_items",
      "void:entry_items",
      "supersede:entry_items",
    ].includes(feature)
  ) {
    function serializeEntryItem(item: EntryItem) {
      return {
        id: item.id,
        entry_id: item.entry_id,
        item_id: item.item_id,
        condition_on_arrival: item.condition_on_arrival,
        completeness_notes: item.completeness_notes,
        outcome: item.outcome,
        resolved_at: item.resolved_at,
        resolution_document_id: item.resolution_document_id,
        notes: item.notes,
        created_at: item.created_at,
        updated_at: item.updated_at,
        created_by: item.created_by,
        updated_by: item.updated_by,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeEntryItem)
      : serializeEntryItem(resource);
  }

  if (
    [
      "create:loan_items",
      "read:loan_items",
      "update:loan_items",
      "void:loan_items",
      "cancel:loan_items",
      "dispatch:loan_items",
      "receive:loan_items",
      "return:loan_items",
    ].includes(feature)
  ) {
    function serializeLoanItem(item: LoanItem) {
      return {
        id: item.id,
        loan_id: item.loan_id,
        item_id: item.item_id,
        status: item.status,
        agreed_value: item.agreed_value,
        currency: item.currency,
        dispatched_at: item.dispatched_at,
        received_at: item.received_at,
        returned_at: item.returned_at,
        special_conditions: item.special_conditions,
        created_at: item.created_at,
        updated_at: item.updated_at,
        created_by: item.created_by,
        updated_by: item.updated_by,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
        cancelled_at: item.cancelled_at,
        cancelled_by: item.cancelled_by,
        cancellation_reason: item.cancellation_reason,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeLoanItem)
      : serializeLoanItem(resource);
  }

  if (
    [
      "create:loans",
      "read:loans",
      "update:loans",
      "cancel:loans",
      "approve:loans",
      "activate:loans",
      "close:loans",
    ].includes(feature)
  ) {
    function serializeLoan(item: Loan) {
      return {
        id: item.id,
        loan_number: item.loan_number,
        direction: item.direction,
        counterparty_agent_id: item.counterparty_agent_id,
        contact_agent_id: item.contact_agent_id,
        purpose: item.purpose,
        starts_on: item.starts_on,
        due_on: item.due_on,
        agreement_document_id: item.agreement_document_id,
        insurance_document_id: item.insurance_document_id,
        exhibition_id: item.exhibition_id,
        terms: item.terms,
        notes: item.notes,
        status: item.status,
        closed_at: item.closed_at,
        approved_at: item.approved_at,
        approved_by: item.approved_by,
        created_at: item.created_at,
        updated_at: item.updated_at,
        created_by: item.created_by,
        updated_by: item.updated_by,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
        cancelled_at: item.cancelled_at,
        cancelled_by: item.cancelled_by,
        cancellation_reason: item.cancellation_reason,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeLoan)
      : serializeLoan(resource);
  }

  if (
    [
      "create:exhibitions",
      "read:exhibitions",
      "read:exhibitions:public",
      "update:exhibitions",
      "schedule:exhibitions",
      "cancel:exhibitions",
    ].includes(feature)
  ) {
    function serializeExhibition(item: Exhibition) {
      const publicValues = {
        id: item.id,
        code: item.code,
        title: item.title,
        description: item.description,
        exhibition_type: item.exhibition_type,
        starts_on: item.starts_on,
        ends_on: item.ends_on,
        status: item.status,
      };
      if (feature === "read:exhibitions:public") return publicValues;
      return {
        ...publicValues,
        organizer_agent_id: item.organizer_agent_id,
        curator_agent_id: item.curator_agent_id,
        location_id: item.location_id,
        is_public: item.is_public,
        internal_notes: item.internal_notes,
        created_at: item.created_at,
        updated_at: item.updated_at,
        created_by: item.created_by,
        updated_by: item.updated_by,
        deleted_at: item.deleted_at,
        deleted_by: item.deleted_by,
        cancelled_at: item.cancelled_at,
        cancelled_by: item.cancelled_by,
        cancellation_reason: item.cancellation_reason,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeExhibition)
      : serializeExhibition(resource);
  }

  if (
    [
      "create:acquisitions",
      "read:acquisitions",
      "update:acquisitions",
      "cancel:acquisitions",
      "approve:acquisitions",
    ].includes(feature)
  ) {
    function serializeAcquisition(item: Acquisition) {
      return {
        id: item.id,
        acquisition_number: item.acquisition_number,
        method: item.method,
        source_agent_id: item.source_agent_id,
        acquisition_date: item.acquisition_date,
        date_description: item.date_description,
        status: item.status,
        title_document_id: item.title_document_id,
        approved_by: item.approved_by,
        approved_at: item.approved_at,
        total_amount: item.total_amount,
        currency: item.currency,
        restrictions: item.restrictions,
        notes: item.notes,
        created_by: item.created_by,
        updated_by: item.updated_by,
        created_at: item.created_at,
        updated_at: item.updated_at,
        voided_at: item.voided_at,
        voided_by: item.voided_by,
        void_reason: item.void_reason,
        supersedes_id: item.supersedes_id,
        cancelled_at: item.cancelled_at,
        cancelled_by: item.cancelled_by,
        cancellation_reason: item.cancellation_reason,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeAcquisition)
      : serializeAcquisition(resource);
  }

  if (
    [
      "create:entry_records",
      "read:entry_records",
      "update:entry_records",
      "receive:entry_records",
      "cancel:entry_records",
      "close:entry_records",
    ].includes(feature)
  ) {
    function serializeEntryRecord(entry: EntryRecord) {
      return {
        id: entry.id,
        created_at: entry.created_at,
        updated_at: entry.updated_at,
        title: entry.title,
        entry_number: entry.entry_number,
        received_at: entry.received_at,
        entry_reason: entry.entry_reason,
        depositor_agent_id: entry.depositor_agent_id,
        owner_agent_id: entry.owner_agent_id,
        received_by: entry.received_by,
        expected_return_date: entry.expected_return_date,
        terms: entry.terms,
        receipt_document_id: entry.receipt_document_id,
        status: entry.status,
        closed_at: entry.closed_at,
        notes: entry.notes,
        voided_at: entry.voided_at,
        voided_by: entry.voided_by,
        void_reason: entry.void_reason,
        supersedes_id: entry.supersedes_id,
        cancelled_at: entry.cancelled_at,
        cancelled_by: entry.cancelled_by,
        cancellation_reason: entry.cancellation_reason,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeEntryRecord)
      : serializeEntryRecord(resource);
  }

  if (feature === "read:audit_events") {
    function serializeAuditEvent(event: AuditEvent) {
      return {
        id: event.id,
        occurred_at: event.occurred_at,
        actor_user_id: event.actor_user_id,
        actor_username: event.actor_username ?? null,
        actor_type: event.actor_type,
        action: event.action,
        entity_type: event.entity_type,
        entity_id: event.entity_id,
        before_data: event.before_data,
        after_data: event.after_data,
        reason: event.reason,
        request_id: event.request_id,
      };
    }

    return Array.isArray(resource)
      ? resource.map(serializeAuditEvent)
      : serializeAuditEvent(resource);
  }

  if (
    [
      "create:item_documents",
      "read:item_documents",
      "read:item_documents:public",
      "update:item_documents",
    ].includes(feature)
  ) {
    function serializeItemDocument(row: ItemDocument) {
      const publicValues = {
        id: row.id,
        item_id: row.item_id,
        document_id: row.document_id,
        relationship_type: row.relationship_type,
      };
      if (feature === "read:item_documents:public") return publicValues;
      return {
        ...publicValues,
        notes: row.notes,
        created_at: row.created_at,
        updated_at: row.updated_at,
        deleted_at: row.deleted_at,
        deleted_by: row.deleted_by,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeItemDocument)
      : serializeItemDocument(resource);
  }

  if (
    [
      "create:item_media",
      "read:item_media",
      "read:item_media:public",
      "update:item_media",
    ].includes(feature)
  ) {
    function serializeItemMedia(resource: ItemMedia) {
      const publicValues = {
        id: resource.id,
        item_id: resource.item_id,
        media_asset_id: resource.media_asset_id,
        caption: resource.caption,
        alt_text: resource.alt_text,
        position: resource.position,
        is_cover: resource.is_cover,
      };
      if (feature === "read:item_media:public") return publicValues;
      return {
        ...publicValues,
        is_public: resource.is_public,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    return Array.isArray(resource)
      ? resource.map(serializeItemMedia)
      : serializeItemMedia(resource);
  }

  if (
    [
      "create:item_agent_roles",
      "read:item_agent_roles",
      "update:item_agent_roles",
    ].includes(feature)
  ) {
    function serializeItemAgentRole(resource: ItemAgentRole) {
      return {
        id: resource.id,
        item_id: resource.item_id,
        agent_id: resource.agent_id,
        role: resource.role,
        attribution_status: resource.attribution_status,
        start_year: resource.start_year,
        end_year: resource.end_year,
        date_description: resource.date_description,
        source_document_id: resource.source_document_id,
        notes: resource.notes,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    return Array.isArray(resource)
      ? resource.map(serializeItemAgentRole)
      : serializeItemAgentRole(resource);
  }

  if (
    [
      "create:item_identifiers",
      "read:item_identifiers",
      "update:item_identifiers",
    ].includes(feature)
  ) {
    function serializeItemIdentifier(resource: ItemIdentifier) {
      return {
        id: resource.id,
        item_id: resource.item_id,
        identifier_type: resource.identifier_type,
        value: resource.value,
        issuer_agent_id: resource.issuer_agent_id,
        notes: resource.notes,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }

    return Array.isArray(resource)
      ? resource.map(serializeItemIdentifier)
      : serializeItemIdentifier(resource);
  }

  if (
    [
      "create:collection_items",
      "read:collection_items",
      "read:collection_items:public",
      "update:collection_items",
    ].includes(feature)
  ) {
    function serializeCollectionItem(resource: CollectionItem) {
      const publicValues = {
        id: resource.id,
        record_code: resource.record_code,
        collection_id: resource.collection_id,
        category_id: resource.category_id,
        title: resource.title,
        object_name: resource.object_name,
        description: resource.description,
        historical_context: resource.historical_context,
        provenance_summary: resource.provenance_summary,
        production_start_year: resource.production_start_year,
        production_end_year: resource.production_end_year,
        production_date_description: resource.production_date_description,
        production_place: resource.production_place,
        inscriptions: resource.inscriptions,
        is_featured: resource.is_featured,
        published_at: resource.published_at,
      };
      if (feature === "read:collection_items:public") return publicValues;
      return {
        ...publicValues,
        parent_item_id: resource.parent_item_id,
        cataloguing_status: resource.cataloguing_status,
        accession_status: resource.accession_status,
        publication_status: resource.publication_status,
        internal_notes: resource.internal_notes,
        is_active: resource.is_active,
        published_by: resource.published_by,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeCollectionItem)
      : serializeCollectionItem(resource);
  }

  if (
    [
      "create:documents",
      "read:documents",
      "update:documents",
      "read:documents:public",
    ].includes(feature)
  ) {
    function serializeDocument(resource: Document) {
      const publicValues = {
        id: resource.id,
        title: resource.title,
        document_type: resource.document_type,
        reference_number: resource.reference_number,
        document_date: resource.document_date,
        date_description: resource.date_description,
        author_agent_id: resource.author_agent_id,
        external_url: resource.external_url,
        mime_type: resource.mime_type,
        size_bytes: resource.size_bytes,
        description: resource.description,
      };
      if (feature === "read:documents:public") return publicValues;
      return {
        ...publicValues,
        storage_key: resource.storage_key,
        checksum_sha256: resource.checksum_sha256,
        physical_location_id: resource.physical_location_id,
        access_level: resource.access_level,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
        deleted_by: resource.deleted_by,
      };
    }
    return Array.isArray(resource)
      ? resource.map(serializeDocument)
      : serializeDocument(resource);
  }

  if (
    feature === "create:media" ||
    feature === "read:media" ||
    feature === "update:media" ||
    feature === "delete:media"
  ) {
    function serializeMedia(resource: Media) {
      return {
        id: resource.id,
        storage_key: resource.storage_key,
        original_filename: resource.original_filename,
        media_type: resource.media_type,
        mime_type: resource.mime_type,
        size_bytes: resource.size_bytes,
        checksum_sha256: resource.checksum_sha256,
        width_px: resource.width_px,
        height_px: resource.height_px,
        duration_seconds: resource.duration_seconds,
        creator_agent_id: resource.creator_agent_id,
        captured_at: resource.captured_at,
        credit_line: resource.credit_line,
        rights_statement: resource.rights_statement,
        license_uri: resource.license_uri,
        publication_allowed: resource.publication_allowed,
        created_at: resource.created_at,
        updated_at: resource.updated_at,
        deleted_at: resource.deleted_at,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeMedia);
    }

    return serializeMedia(resource);
  }

  if (feature === "read:media:public") {
    function serializeMedia(resource: Media) {
      return {
        id: resource.id,
        original_filename: resource.original_filename,
        media_type: resource.media_type,
        mime_type: resource.mime_type,
        size_bytes: resource.size_bytes,
        width_px: resource.width_px,
        height_px: resource.height_px,
        duration_seconds: resource.duration_seconds,
        creator_agent_id: resource.creator_agent_id,
        captured_at: resource.captured_at,
        credit_line: resource.credit_line,
        rights_statement: resource.rights_statement,
        license_uri: resource.license_uri,
      };
    }

    if (Array.isArray(resource)) {
      return resource.map(serializeMedia);
    }

    return serializeMedia(resource);
  }
}

function validateUser(user: User | (AnonymousUser & { id?: string })) {
  if (!user) {
    const validationError = new ValidationError({
      message: `Nenhum "user" foi especificado para a ação de autorização.`,
      action: `Contate o suporte.`,
    });
    throw new InternalServerError({
      cause: validationError,
    });
  }

  if (!user.features || !Array.isArray(user.features)) {
    const validationError = new ValidationError({
      message: `"user" não possui "features" ou não é um array.`,
      action: `Contate o suporte.`,
    });

    throw new InternalServerError({
      cause: validationError,
    });
  }
}

function validateFeature(feature: string) {
  if (!feature) {
    const validationError = new ValidationError({
      message: `Nenhuma "feature" foi especificada para a ação de autorização.`,
      action: `Contate o suporte.`,
    });

    throw new InternalServerError({
      cause: validationError,
    });
  }

  if (!availableFeatures.has(feature)) {
    const validationError = new ValidationError({
      message: `A feature '${feature}' não está disponível na lista de features existentes.`,
      action: `Contate o suporte.`,
    });

    throw new InternalServerError({
      cause: validationError,
    });
  }
}

function validateResource(resource: any) {
  if (!resource) {
    throw new InternalServerError({
      cause:
        "É necessário fornecer um `resource` em `authorization.filterOutput()`.",
    });
  }
}

const authorization = {
  can,
  filterInput,
  filterOutput,
};

export default authorization;
