// Permissive types for the external Muktainagar Daily Supabase project.
// The legacy code uses the real schema at runtime; this keeps TS quiet.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type AnyRow = Record<string, any>;
type AnyTable = {
  Row: AnyRow;
  Insert: AnyRow;
  Update: AnyRow;
  Relationships: [];
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.5" };
  public: {
    Tables: Record<string, AnyTable>;
    Views: Record<string, AnyTable>;
    Functions: Record<string, { Args: AnyRow; Returns: any }>;
    Enums: Record<string, string>;
    CompositeTypes: Record<string, AnyRow>;
  };
};
