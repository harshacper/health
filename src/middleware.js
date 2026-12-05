import { updateSession } from '@/utils/supabase/middleware';

export async function middleware(request) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|hormoneher-speech/|medicine-labels/|hormoneher\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wasm|onnx)$).*)'
  ]
};
