const model = process.env.EMBEDDING_MODEL || 'bge-small-zh-v1.5';
const indexVersion = [model, process.env.EMBEDDING_REVISION || '75c43b0-int8', 'chunk420-v1'].join('/');
const minScore = Number(process.env.RAG_MIN_SCORE || 0.42);
if (!Number.isFinite(minScore) || minScore < -1 || minScore > 1) throw Error('RAG_MIN_SCORE must be in [-1, 1]');

function passages(body) {
  const parts = [];
  for (let start = 0; start < body.length;) {
    let end = Math.min(start + 420, body.length);
    if (end < body.length) {
      const boundary = [...body.slice(start+250,end).matchAll(/[\n。！？.!?]/g)].at(-1);
      if (boundary) end = start + 251 + boundary.index;
      if (/[\uD800-\uDBFF]/.test(body[end-1])) end--;
    }
    if (body.slice(start,end).trim()) parts.push({start,end});
    if (end === body.length) break;
    start = end-60;
    if (/[\uDC00-\uDFFF]/.test(body[start])) start++;
  }
  return parts;
}
async function embed(texts) {
  const base = process.env.EMBEDDING_BASE_URL || 'http://embedding:8080/v1';
  try {
    const response = await fetch(base.replace(/\/$/,'')+'/embeddings', {
      method:'POST', signal:AbortSignal.timeout(30000),
      headers:{ 'Content-Type':'application/json', ...(process.env.EMBEDDING_API_KEY && {Authorization:'Bearer '+process.env.EMBEDDING_API_KEY}) },
      body:JSON.stringify({model,input:texts}),
    });
    if (!response.ok) throw Error('Embedding request failed');
    const { data } = await response.json();
    if (!Array.isArray(data) || data.length !== texts.length) throw Error('Invalid embedding count');
    return data.sort((a,b)=>a.index-b.index).map(({index, embedding}, i) => {
      if (index !== i || !Array.isArray(embedding) || !embedding.length || !embedding.every(Number.isFinite)) throw Error('Invalid embedding');
      const norm = Math.sqrt(embedding.reduce((sum,x)=>sum+x*x,0));
      if (!Number.isFinite(norm) || !norm) throw Error('Invalid embedding norm');
      const vector = Buffer.alloc(embedding.length*4);
      embedding.forEach((value,dim)=>vector.writeFloatLE(value/norm,dim*4));
      return vector;
    });
  } catch (cause) {
    throw Object.assign(Error('向量服务暂不可用，请稍后重试。',{cause}),{status:503});
  }
}

async function indexSource(title, body) {
  const parts = passages(body);
  const vectors = [];
  for (let i=0;i<parts.length;i+=16) {
    const batch = parts.slice(i,i+16);
    const result = await embed(batch.map(p=>title.slice(0,64)+'\n'+body.slice(p.start,p.end)));
    batch.forEach((part,n)=>vectors.push({...part,vector:result[n]}));
  }
  return { vectorVersion:indexVersion, vectors };
}
function similarity(query, raw) {
  const vector = Buffer.isBuffer(raw) ? raw : Buffer.from(raw.buffer);
  if (vector.length !== query.length) throw Object.assign(Error('向量维度不一致，请更新 EMBEDDING_REVISION 后重建索引。'),{status:503});
  let dot = 0;
  for (let i=0; i<vector.length; i+=4) dot += query.readFloatLE(i) * vector.readFloatLE(i);
  return dot;
}
async function retrieve(project, question, kinds = ['source']) {
  const { Entry } = require('./library');
  const scope = { project, kind:{ $in:kinds } };
  if (!await Entry.exists(scope)) return [];
  const [query] = await embed([question]);
  const cursor = Entry.find(scope).select('kind title body revision +vectorVersion +vectors').lean().cursor();
  const best = [];
  for await (const entry of cursor) {
    let vectors = entry.vectors;
    if (entry.vectorVersion !== indexVersion || !vectors?.length) {
      const index = await indexSource(entry.title,entry.body);
      const saved = await Entry.updateOne({...scope,_id:entry._id,revision:entry.revision},{$set:index},{timestamps:false});
      if (!saved.matchedCount) continue;
      vectors = index.vectors;
    }
    for (const {vector,start,end} of vectors) {
      const score = similarity(query,vector);
      if (score < minScore || (best.length === 4 && score <= best[3].score)) continue;
      best.push({ entryId:String(entry._id), kind:entry.kind, title:entry.title, revision:entry.revision || 0,
        start,end,excerpt:entry.body.slice(start,end),score });
      best.sort((a,b)=>b.score-a.score);
      if (best.length > 4) best.pop();
    }
  }
  return best;
}
module.exports = { indexSource, retrieve };
