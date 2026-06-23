export type AuthMode = "admin" | "company";

export type Session = {
  baseUrl: string;
  adminToken: string;
  companyApiKey: string;
};

export type ApiRecord = Record<string, unknown> & {
  id?: string | number;
  name?: string;
  title?: string;
  model_name?: string;
};

export type FieldType = "text" | "number" | "textarea" | "password" | "checkbox";

export type Field = {
  name: string;
  label: string;
  type?: FieldType;
  placeholder?: string;
  required?: boolean;
};

export type ResourceConfig = {
  key: string;
  title: string;
  description: string;
  listPath: string;
  createPath: string;
  updatePath?: (record: ApiRecord) => string;
  deletePath?: string;
  auth: AuthMode;
  listAuth?: AuthMode;
  writeAuth?: AuthMode;
  columns: string[];
  filterFields?: Field[];
  createFields: Field[];
  updateFields?: Field[];
};
