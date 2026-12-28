import { localSupabase } from '../supabase/cli';
import { seed } from './seed';

const email = 'test@example.com';

await seed(localSupabase(), email);
console.log(`Seeded the local test user ${email}.`);
