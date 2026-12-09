function openChatStream(ctx) {
  ctx.respond = false;
  ctx.status = 200;
  ctx.set('Content-Type', 'application/x-ndjson; charset=utf-8');
  ctx.set('Cache-Control', 'no-store, no-transform');
  ctx.set('X-Accel-Buffering', 'no');
  if (!ctx.res.destroyed) ctx.res.flushHeaders();

  async function write(packet) {
    if (ctx.res.destroyed || ctx.res.writableEnded) return;
    // A slow subscriber can reopen the persisted snapshot without stalling generation.
    if (ctx.res.writableLength > 65536) { ctx.res.destroy(); return; }
    ctx.res.write(JSON.stringify(packet) + '\n');
  }
  return {
    async event(payload) {
      if (payload.type === 'text_delta') await write({ type:'delta', text:payload.text });
      else if (payload.type === 'attempt_discarded') await write({ type:'reset' });
      else if (payload.type === 'tool_started') await write({ type:'tool' });
    },
    finish(packet) {
      if (!ctx.res.destroyed && !ctx.res.writableEnded) ctx.res.end(JSON.stringify(packet) + '\n');
    },
  };
}
module.exports = { openChatStream };
