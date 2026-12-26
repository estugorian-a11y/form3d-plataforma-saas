import "server-only";
import type { ProjectSummary } from "../services/projects";
import type { ConfigurationSummary } from "../services/configurations";
import type { LibraryModel } from "../services/library";

/** Public API shapes. Kept apart from internal types so that refactoring cannot change the contract by accident. */

export const projectJson = (project: ProjectSummary) => ({
  id: project.id,
  name: project.name,
  description: project.description,
  status: project.status.toLowerCase(),
  configurations: project._count.configurations,
  created_at: project.createdAt.toISOString(),
  updated_at: project.updatedAt.toISOString(),
  published_at: project.publishedAt?.toISOString() ?? null,
});

export const configurationJson = (configuration: ConfigurationSummary) => ({
  id: configuration.id,
  name: configuration.name,
  state: configuration.state,
  updated_at: configuration.updatedAt.toISOString(),
});

export const modelJson = (model: LibraryModel) => ({
  id: model.id,
  name: model.name,
  original_format: model.originalFormat,
  updated_at: model.updatedAt.toISOString(),
  versions: model.versions.map((version) => ({
    id: version.id,
    number: version.number,
    bytes: version.bytes,
    triangles: version.stats.triangles,
    size_mm: version.stats.size,
    created_at: version.createdAt.toISOString(),
  })),
});
