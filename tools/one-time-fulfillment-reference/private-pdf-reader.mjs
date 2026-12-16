// Server-only read adapter; use a dedicated execute-only PostgreSQL identity.
export function createPrivatePdfReader(pool){
 if(typeof pool?.query!=='function')throw Error('Missing dedicated PDF reader');
 return async ({buyer,sku,fileKey})=>{
  const result=await pool.query('SELECT filename,pdf_bytes FROM lgu_fulfillment.read_private_pdf($1,$2,$3)',[buyer,sku,fileKey]);
  return result.rowCount===1?{filename:result.rows[0].filename,bytes:ArrayBuffer.isView(result.rows[0].pdf_bytes)?Buffer.from(result.rows[0].pdf_bytes):null}:null;
 };
}
