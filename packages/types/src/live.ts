export type LiveVersions = {
  catalog: string;
  methods: string;
  orders?: string;
  payments?: string;
  staff?: string;
};
export type LiveSnapshot = {
  versions: LiveVersions;
  pollMs: number;
  ticket?: string;
};
