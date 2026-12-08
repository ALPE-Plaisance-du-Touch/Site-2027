/** Tells Docker that this server answers. It never calls the backend, which has its own check. */
export function GET() {
  return new Response('ok');
}
