export default {
  fetch(request) {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    return Response.json({ available: false }, { headers: { 'Cache-Control': 'no-store' } });
  },
};
