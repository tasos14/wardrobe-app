import type { TestProject } from 'vitest/node';
import { localSupabase, supabaseCli, type SupabaseSettings } from '../supabase/cli';

declare module 'vitest' {
  export interface ProvidedContext {
    supabase: SupabaseSettings;
  }
}

export default function setup(project: TestProject) {
  supabaseCli(['start']);
  supabaseCli(['migration', 'up']);
  project.provide('supabase', localSupabase());
}
