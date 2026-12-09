const { defineTool, jsonSchema } = require('@violoop-ai/agent-sdk');
const maxBytes = 4 * 1024 * 1024;
function validateFiles(files) {
  if (!Array.isArray(files) || files.length > 32) throw Error('每个会话最多保存 32 个文件');
  let total = 0;
  const names = new Set();
  return files.map(file => {
    if (!file || typeof file !== 'object') throw Error('附件格式无效');
    const {name,data} = file;
    if (typeof name !== 'string' || !/^[\p{L}\p{N}_ -][\p{L}\p{N}_. ()\[\]（）【】-]{0,95}$/u.test(name) || names.has(name)
      || typeof data !== 'string') throw Error('附件名称无效或重复，请使用不超过 96 个字符的普通文件名');
    if (data.length > Math.ceil(maxBytes/3)*4) throw Error('会话文件合计最多 4 MiB');
    names.add(name);
    const bytes = Buffer.from(data,'base64');
    total += bytes.length;
    if (total > maxBytes) throw Error('会话文件合计最多 4 MiB');
    if (bytes.toString('base64') !== data) throw Error('附件编码无效');
    return {name,data};
  });
}
function fileList(files) {
  return files.map(file => ({name:file.name,size:Buffer.from(file.data,'base64').length}));
}
function sandboxTool(workspace, signal) {
  const endpoint = process.env.SANDBOX_URL, token = process.env.SANDBOX_TOKEN;
  if (!endpoint || !token) return [];
  let tail = Promise.resolve();
  return [defineTool({
    name:'run_python', version:'1', effect:'write', replay:'never',
    description:'在当前会话的离线 Python 沙盒执行代码。工作目录 /workspace 的顶层文件在本轮成功后保存，可在后续对话中继续编辑。预装 Pillow、python-pptx、ReportLab 和文泉驿中文字体。打印简短结果，生成的文件直接出现在会话文件列表。保留旧版请使用新文件名。',
    input:jsonSchema({type:'object',properties:{code:{type:'string',maxLength:24000}},required:['code'],additionalProperties:false}),
    execute({code}) {
      const result = tail.then(()=>execute(code));
      tail = result.catch(()=>{});
      return result;
    },
  })];
  async function execute(code) {
      let ok = false, result;
      try {
        if (typeof code !== 'string' || code.length > 24000) throw Error();
        const r = await fetch(endpoint.replace(/\/$/,'')+'/execute',{method:'POST',
          headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify({code,files:workspace.files}), signal:AbortSignal.any([signal,AbortSignal.timeout(35000)])});
        if (!r.ok) throw Error();
        const packet = await r.json();
        ok = packet.ok === true;
        if (ok) workspace.files = validateFiles(packet.files);
        result = {output:String(packet.log || '').slice(0,8192),files:fileList(workspace.files)};
      } catch { ok = false; result = {error:'沙盒执行失败、超时或文件超过限额。'}; }
      return {kind:'result',result:{status:ok?'succeeded':'failed',content:[{type:'text',text:JSON.stringify(result)}]}};
  }
}
module.exports = {sandboxTool,fileList,validateFiles};
