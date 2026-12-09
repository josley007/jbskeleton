export interface Attachment { name:string; data:string }
export interface WorkspaceFile { name:string; size:number }
const images: Record<string,string> = {
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif',
  webp:'image/webp', bmp:'image/bmp', avif:'image/avif', svg:'image/svg+xml',
}
export function imageType(name:string) {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  return Object.prototype.hasOwnProperty.call(images,ext) ? images[ext] : ''
}
export function sizeLabel(bytes:number) {
  if (bytes < 1024) return bytes+' B'
  if (bytes < 1024*1024) return Math.ceil(bytes/1024)+' KB'
  return (bytes/(1024*1024)).toFixed(1)+' MiB'
}
export function readAttachment(file:File):Promise<Attachment> {
  return new Promise((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload = ()=>resolve({name:file.name,data:String(reader.result).split(',')[1] || ''})
    reader.onerror = ()=>reject(new Error('无法读取 '+file.name))
    reader.readAsDataURL(file)
  })
}
