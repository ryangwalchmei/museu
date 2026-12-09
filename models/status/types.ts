export interface DependencyStatus {
  status: "operational" | "unavailable";
  response_time_ms?: number;
  version?: string;
  max_connections?: number;
  opened_connections?: number;
  protocol?: string;
  region?: string;
}

export interface ApplicationStatus {
  updated_at: string;
  status: "operational" | "degraded";
  dependencies: {
    application: DependencyStatus;
    database: DependencyStatus;
    email: DependencyStatus;
    storage: DependencyStatus;
  };
}
