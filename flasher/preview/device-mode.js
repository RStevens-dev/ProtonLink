// The hosted rehearsal has no reference to navigator.serial and no raw backup download.
const virtualSerial=new EventTarget();
virtualSerial.requestPort=async()=>new EventTarget();
export const serial=()=>virtualSerial;

export function keepBackup(data,hash){
  const copy=new DataTransfer();
  copy.items.add(new File([data],'simulation-only.bin',{type:'application/octet-stream'}));
  document.getElementById('restoreFile').files=copy.files;
  document.getElementById('restoreDigest').value=hash;
  return {state:'VIRTUAL BACKUP READY',capture:'VIRTUAL BACKUP / IN MEMORY',preparation:'Keeping the backup inside this tab.',
    result:'Virtual backup ready',verify:'Confirm the virtual backup before enabling the simulated installation.'};
}
