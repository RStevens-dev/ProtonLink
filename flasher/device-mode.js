// Real Web Serial and backup output. The preview builder replaces this module.
export const serial=()=>navigator.serial;
export function keepBackup(data){
  const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.href=url;
  a.download='waveshare-original-'+new Date().toISOString().replace(/[:.]/g,'-')+'.bin';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  return {state:'BACKUP READ / VERIFY DOWNLOAD',capture:'SAVING BACKUP / DOWNLOAD', preparation:'Preparing browser download.',
    result:'Backup download started',verify:'Confirm the saved file size before enabling installation.'};
}
