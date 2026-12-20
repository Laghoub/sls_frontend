type Receipt = 'pending' | 'submitted';
/**
 * No personal data, fingerprint or answer stored. A unique record per campaign
 * is reserved in a read-write IndexedDB transaction before the HTTP request.
 * This prevents double-clicks and concurrent tabs in the same browser profile.
 */
export class SurveyReceiptStore {
  private database(): Promise<IDBDatabase> {
    return new Promise((resolve,reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('STORAGE_UNAVAILABLE')); return; }
      const request = indexedDB.open('sls-excellence-receipts',1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('receipts')) request.result.createObjectStore('receipts');
      };
      request.onsuccess = () => { const db=request.result; db.onversionchange=()=>db.close(); resolve(db); };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('STORAGE_UNAVAILABLE'));
    });
  }
  async read(campaignId:number): Promise<Receipt | null> {
    const db = await this.database();
    try {
      return await new Promise<Receipt|null>((resolve,reject) => {
        const tx=db.transaction('receipts','readonly');
        const req=tx.objectStore('receipts').get(campaignId);
        req.onsuccess=()=>resolve(req.result === 'submitted' || req.result === 'pending' ? req.result : null);
        req.onerror=()=>reject(req.error);
        tx.onabort=()=>reject(tx.error);
      });
    } finally { db.close(); }
  }
  async reserve(campaignId:number): Promise<boolean> {
    const db=await this.database();
    try {
      return await new Promise<boolean>((resolve,reject) => {
        const tx=db.transaction('receipts','readwrite');
        const store=tx.objectStore('receipts');
        const read=store.get(campaignId);
        let reserved=false;
        read.onsuccess=()=>{ if (read.result === undefined) { store.add('pending',campaignId); reserved=true; } };
        tx.oncomplete=()=>resolve(reserved);
        tx.onerror=()=>reject(tx.error);
        tx.onabort=()=>reject(tx.error);
      });
    } finally { db.close(); }
  }
  async mark(campaignId:number, state:Receipt|null): Promise<void> {
    const db=await this.database();
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('receipts','readwrite'), store=tx.objectStore('receipts');
        if(state===null) store.delete(campaignId); else store.put(state,campaignId);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error);
        tx.onabort=()=>reject(tx.error);
      });
    } finally { db.close(); }
  }
}
