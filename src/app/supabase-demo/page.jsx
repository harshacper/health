import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export default async function SupabaseDemoPage() {
  const cookieStore = cookies();
  const supabase = createClient(cookieStore);

  const { data: todos, error } = await supabase.from('todos').select();

  return (
    <div className="max-w-2xl mx-auto py-8 space-y-4">
      <h1 className="text-2xl font-bold">Supabase Connection Check</h1>
      {error ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Connected to Supabase, but querying <code>todos</code> returned:{' '}
          <strong>{error.message}</strong>
        </div>
      ) : todos && todos.length > 0 ? (
        <ul className="list-disc pl-6 space-y-1">
          {todos.map((todo) => (
            <li key={todo.id}>{todo.name}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-600">
          Connected to Supabase! The <code>todos</code> table is currently empty.
        </p>
      )}
    </div>
  );
}
